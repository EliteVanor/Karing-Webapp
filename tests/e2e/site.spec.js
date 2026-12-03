// End-to-end checks of every page, run offline against a Firebase stub
// (tests/support/firebase-stub.js) and made-up data (tests/support/fixtures.js).
import { test, expect } from "@playwright/test";
import { installRoutes, ORIGIN } from "../support/harness.mjs";
import { sampleData, xssData } from "../support/fixtures.js";

const SIGNED_IN = { uid: "u1", email: "family@example.com" };

async function open(page, path, stub = { data: sampleData }) {
  const problems = [];
  page.on("pageerror", (e) => problems.push(`JS error: ${e.message}`));
  page.on("response", (r) => {
    if (r.url().startsWith(ORIGIN) && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
  });
  await installRoutes(page, stub);
  await page.goto(`${ORIGIN}/${path}`);
  return problems;
}

const PAGES = ["index.html", "info.html", "care.html", "patient.html", "news.html",
  "article.html?id=a1", "patient-detail.html?id=p1", "signin.html", "signup.html"];

for (const path of PAGES) {
  test(`${path} loads with no JS errors or broken local files`, async ({ page }) => {
    const problems = await open(page, path, { data: sampleData, user: SIGNED_IN });
    await expect(page.locator("#site-nav .logo")).toHaveText("Karing");
    await expect(page.locator("#site-footer .copyright")).toContainText("Karing");
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });
}

test("unknown pages get the 404 page, styled, at any depth", async ({ page }) => {
  for (const path of ["nope.html", "a/b/c"]) {
    await open(page, path);
    await expect(page.locator("main h1")).toHaveText("404");
    await expect(page.locator("#site-nav .logo")).toHaveText("Karing");
    await expect(page.locator("main .auth-card")).toHaveCSS("border-radius", "16px");
  }
});

// The 2023 layout is fixed-width, so phones zoom out and the fixed nav ends up
// off-screen (see README, known limitations). Interaction tests run on desktop;
// the mobile project still checks every page loads and renders its data.
const desktopOnly = () => test.skip(({ isMobile }) => isMobile, "fixed-width layout: nav is off-screen on phones");

test.describe("navigation", () => {
  desktopOnly();
  test("marks the current page", async ({ page }) => {
    await open(page, "news.html");
    await expect(page.locator('#site-nav a[aria-current="page"]')).toHaveText("Tin Tức");
  });

  test("contact modal opens, and closes with the button, Escape and the backdrop", async ({ page }) => {
    await open(page, "index.html");
    const modal = page.locator("#contact-modal");
    const opener = page.getByRole("button", { name: "Liên Hệ" });

    await opener.click();
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: "Hủy" }).click();
    await expect(modal).toBeHidden();

    await opener.click();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(opener).toBeFocused();

    await opener.click();
    await modal.click({ position: { x: 5, y: 5 } });
    await expect(modal).toBeHidden();
  });

  test("login modal signs in through Firebase and reports errors in Vietnamese", async ({ page }) => {
    await open(page, "index.html");
    await page.getByRole("button", { name: "Đăng nhập" }).first().click();
    const form = page.locator("#login-form");
    await form.getByLabel("Email").fill("family@example.com");
    await form.getByLabel("Mật khẩu").fill("wrong-password");
    await form.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(form.locator(".form-message")).toHaveText("Email hoặc mật khẩu không đúng.");

    await form.getByLabel("Mật khẩu").fill("correct-horse");
    await form.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(form.locator(".form-message")).toHaveText("Xin chào, family@example.com");
  });
});

test.describe("news", () => {
  test("lists articles and links to each one", async ({ page }) => {
    await open(page, "news.html");
    await expect(page.locator("#loading")).toBeHidden();
    const titles = page.locator("#news-list .article h3");
    await expect(titles).toHaveCount(3);
    await titles.first().click();
    await expect(page).toHaveURL(/article\.html\?id=a1$/);
    await expect(page.locator("#detail h1")).toHaveText(sampleData.aricles.a1.title);
    await expect(page).toHaveTitle(`${sampleData.aricles.a1.title} | Karing`);
  });

  test("article without an id, with an unknown id or an invalid id says not found", async ({ page }) => {
    const problems = await open(page, "article.html");
    for (const query of ["", "?id=missing", "?id=a.b", "?id=x%23y"]) {
      await page.goto(`${ORIGIN}/article.html${query}`);
      await expect(page.locator("#detail")).toHaveText("Không tìm thấy bài viết.");
    }
    expect(problems).toEqual([]);
  });

  test("article with no image shows no stray text", async ({ page }) => {
    await open(page, "article.html?id=noimage");
    await expect(page.locator("#detail h1")).toHaveText("Sample article without an image");
    await expect(page.locator("#detail")).not.toContainText("null");
    await expect(page.locator("#detail img")).toHaveCount(0);
  });

  test("shows an empty state and an error state", async ({ page }) => {
    await open(page, "news.html", { data: {} });
    await expect(page.locator("#news-list")).toHaveText("Chưa có bài viết nào.");
    await page.addInitScript(() => { globalThis.__KARING_STUB__ = { deny: true }; });
    await page.reload();
    await expect(page.locator("#news-list")).toHaveText("Không tải được dữ liệu. Vui lòng thử lại sau.");
  });
});

test.describe("patients", () => {
  test("asks signed-out visitors to sign in and does not show records", async ({ page }) => {
    await open(page, "patient.html");
    await expect(page.locator("#patient-list")).toHaveText("Vui lòng đăng nhập để xem hồ sơ bệnh nhân.");
    await expect(page.locator(".profile-card")).toHaveCount(0);
  });

  test("lists patients with honorifics for signed-in users", async ({ page, isMobile }) => {
    await open(page, "patient.html", { data: sampleData, user: SIGNED_IN });
    const names = page.locator("#patient-list .profile-card h3");
    await expect(names).toHaveText(["Ông Nguyễn Văn A", "Bà Trần Thị B"]);
    // Click the middle of the name: the age row overlaps it, and used to swallow this click.
    if (isMobile) await page.goto(`${ORIGIN}/patient-detail.html?id=p1`);
    else await names.first().click({ position: { x: 200, y: 16 } });
    await expect(page).toHaveURL(/patient-detail\.html\?id=p1$/);
    await expect(page.locator("#detail h1")).toHaveText("Ông Nguyễn Văn A");
  });

  test("permission errors from the database ask the user to sign in", async ({ page }) => {
    await open(page, "patient.html", { deny: true, user: SIGNED_IN });
    await expect(page.locator("#patient-list")).toHaveText("Vui lòng đăng nhập để xem hồ sơ bệnh nhân.");
  });
});

test.describe("database content is shown as text, never run as code", () => {
  for (const path of ["news.html", "article.html?id=evil", "patient.html", "patient-detail.html?id=evil"]) {
    test(path, async ({ page }) => {
      await open(page, path, { data: xssData, user: SIGNED_IN });
      await page.waitForLoadState("networkidle");
      await expect(page.locator("body")).toContainText("<img src=x");
      expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    });
  }
});

test.describe("accounts", () => {
  test("sign in, see the greeting, sign out", async ({ page }) => {
    await open(page, "signin.html");
    const form = page.locator("#signin-form");
    await form.getByLabel("Email").fill("family@example.com");
    await form.getByLabel("Mật khẩu").fill("wrong-password");
    await form.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page.locator("#form-message")).toHaveText("Email hoặc mật khẩu không đúng.");

    await form.getByLabel("Mật khẩu").fill("correct-horse");
    await form.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page.locator("#greeting")).toHaveText("Xin chào, family@example.com");
    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(form).toBeVisible();
  });

  test("sign up shows the success message", async ({ page }) => {
    await open(page, "signup.html");
    const form = page.locator("#signup-form");
    await form.getByLabel("Email").fill("new@example.com");
    await form.getByLabel("Mật khẩu").fill("secret123");
    await form.getByRole("button", { name: "Đăng ký" }).click();
    await expect(page.locator("#signup-done")).toContainText("Bạn đã đăng ký thành công.");
  });
});

// The Firebase SDK is downloaded from www.gstatic.com and the database is a
// live connection; either can fail or hang on a real network.
test.describe("unreliable network", () => {
  const failGstatic = (page, times) => {
    const failures = new Map();
    return page.route("https://www.gstatic.com/**", (route) => {
      const url = route.request().url();
      const n = failures.get(url) ?? 0;
      failures.set(url, n + 1);
      return n < times ? route.abort() : route.fallback();
    });
  };

  test("pages recover by themselves when an SDK download fails once", async ({ page }) => {
    await installRoutes(page, { data: sampleData, user: SIGNED_IN });
    await failGstatic(page, 1);
    await page.goto(`${ORIGIN}/news.html`);
    await expect(page.locator("#news-list .article")).toHaveCount(3);
    await page.goto(`${ORIGIN}/patient.html`);
    await expect(page.locator("#patient-list .profile-card")).toHaveCount(2);
  });

  // Many browsers remember a failed module download for the life of the page,
  // so every in-page retry fails too. Failing every SDK download until the page
  // navigates again emulates that on any browser: the page must reload once by itself.
  test("pages reload once by themselves when in-page retries cannot help", async ({ page }) => {
    await installRoutes(page, { data: sampleData, user: SIGNED_IN });
    let navigations = 0;
    page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) navigations++; });
    await page.route("https://www.gstatic.com/**", (route) => (navigations < 2 ? route.abort() : route.fallback()));
    await page.goto(`${ORIGIN}/news.html`);
    await expect(page.locator("#news-list .article")).toHaveCount(3, { timeout: 10000 });
  });

  test("when the SDK cannot be downloaded, pages say so and offer a reload", async ({ page }) => {
    await installRoutes(page, { data: sampleData, user: SIGNED_IN });
    await failGstatic(page, Infinity);
    for (const [path, list] of [["news.html", "#news-list"], ["patient.html", "#patient-list"]]) {
      await page.goto(`${ORIGIN}/${path}`);
      await expect(page.locator(list)).toContainText("kiểm tra kết nối mạng", { timeout: 10000 });
      await expect(page.locator("#loading")).toBeHidden();
      await expect(page.locator(`${list} .reload-btn`)).toBeVisible();
    }
    await page.goto(`${ORIGIN}/signin.html`);
    await expect(page.locator("#form-message")).toContainText("kiểm tra kết nối mạng", { timeout: 10000 });
  });

  test("a database that does not answer gets a slow-connection message", async ({ page }) => {
    await page.clock.install();
    await open(page, "news.html", { data: sampleData, stall: true });
    await expect(page.locator("#news-list")).not.toContainText("Kết nối đang chậm");
    await page.clock.fastForward(16000);
    await expect(page.locator("#news-list")).toContainText("Kết nối đang chậm");
    await expect(page.locator("#news-list .reload-btn")).toBeVisible();
  });
});

test.describe("layout fits the screen", () => {
  for (const path of PAGES) {
    test(`${path} never scrolls sideways`, async ({ page }) => {
      await open(page, path, { data: sampleData, user: SIGNED_IN });
      await expect(page.locator("#site-nav .logo")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const { pageWidth, screenWidth, navRight } = await page.evaluate(() => ({
        pageWidth: document.documentElement.scrollWidth,
        screenWidth: window.innerWidth,
        navRight: document.getElementById("site-nav").getBoundingClientRect().right,
      }));
      expect(pageWidth).toBeLessThanOrEqual(screenWidth);
      expect(navRight).toBeLessThanOrEqual(screenWidth);
    });
  }

  test("small screens fold the nav links behind a menu button", async ({ page, isMobile }) => {
    await open(page, "index.html");
    const toggle = page.locator(".nav-toggle");
    const link = page.locator("#nav-menu a", { hasText: "Tin Tức" });
    if (!isMobile) {
      await expect(toggle).toBeHidden();
      await expect(link).toBeVisible();
      return;
    }
    await expect(link).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(link).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(link).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await page.locator("#nav-menu [data-open=login-modal]").click();
    await expect(page.locator("#login-modal")).toBeVisible();
    await page.locator("#login-modal .cancelbtn").click();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await link.click();
    await expect(page).toHaveURL(/news\.html$/);
  });
});

test("old people.html links go to the matching list", async ({ page }) => {
  await open(page, "people.html?type=pt");
  await expect(page).toHaveURL(/\/patient\.html$/);
  await page.goto(`${ORIGIN}/people.html?type=cg`);
  await expect(page).toHaveURL(/\/care\.html$/);
});
