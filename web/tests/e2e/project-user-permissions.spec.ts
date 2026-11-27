import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

async function registerAccount(request: APIRequestContext, username: string) {
  const email = `${username}@example.com`;
  const password = "ProjectAccessTest123!";
  const response = await request.post("/v1/auth/local/register", {
    data: { email, username, password, display_name: username },
  });
  expect(response.ok()).toBeTruthy();
  const { session_token, user_id } = await response.json();
  return { email, password, userId: user_id, headers: { authorization: `Bearer ${session_token}` } };
}

test("the owner manages individual permissions independently on two projects", async ({ page, request }) => {
  const run = randomUUID().slice(0, 8);
  const owner = await registerAccount(request, `owner-${run}`);
  const a = await registerAccount(request, `member-a-${run}`);
  const b = await registerAccount(request, `member-b-${run}`);
  const c = await registerAccount(request, `member-c-${run}`);

  async function createProject(name: string) {
    const response = await request.post("/v1/projects", {
      headers: owner.headers,
      data: { name },
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id as string;
  }

  const first = await createProject("Individual access project one");
  const second = await createProject("Individual access project two");
  await page.goto("/signin");
  await page.locator('input[type="email"]').fill(owner.email);
  await page.locator('input[type="password"]').fill(owner.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).and(page.locator(".auth-submit")).click();
  await expect(page.locator(".projects-create-card")).toBeVisible();

  async function openAccess(project: string) {
    await page.goto(`/project/${project}`);
    const settings = page.getByRole("button", { name: "Settings", exact: true });
    await expect(settings).toBeVisible();
    if (!(await page.locator("#settings-tab-access").isVisible())) await settings.click();
    await page.locator("#settings-tab-access").click();
  }

  async function grant(email: string, role: "ReadOnly" | "ReadWrite") {
    await page.getByRole("textbox", { name: "Find an account", exact: true }).fill(email);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("combobox", { name: "New individual permission", exact: true }).selectOption(role);
    await page.getByRole("button", { name: `Grant individual access to ${email}`, exact: true }).click();
    await expect(page.getByRole("combobox", {
      name: `Individual permission for ${email}`,
      exact: true,
    })).toHaveValue(role);
  }

  await openAccess(first);
  await grant(a.email, "ReadWrite");
  await grant(b.email, "ReadOnly");
  await openAccess(second);
  await grant(b.email, "ReadWrite");
  await grant(c.email, "ReadOnly");

  const openProject = (project: string, headers: Record<string, string>) =>
    request.get(`/v1/projects/${project}/tree`, { headers });
  expect((await openProject(first, a.headers)).status()).toBe(200);
  expect((await openProject(first, b.headers)).status()).toBe(200);
  expect((await openProject(first, c.headers)).status()).toBe(403);
  expect((await openProject(second, a.headers)).status()).toBe(403);
  expect((await openProject(second, b.headers)).status()).toBe(200);
  expect((await openProject(second, c.headers)).status()).toBe(200);

  const firstPath = `/v1/projects/${first}`;
  expect((await request.get(`${firstPath}/access-users/search?q=${b.email}`, { headers: a.headers })).status()).toBe(403);
  expect((await request.get(`${firstPath}/access-users/search?q=%20`, { headers: owner.headers })).status()).toBe(400);
  expect((await request.post(`${firstPath}/roles`, {
    headers: a.headers,
    data: { user_id: b.userId, role: "ReadWrite" },
  })).status()).toBe(403);
  expect((await request.delete(`${firstPath}/roles/${b.userId}`, { headers: a.headers })).status()).toBe(403);

  await openAccess(first);
  const aRole = page.getByRole("combobox", { name: `Individual permission for ${a.email}`, exact: true });
  await aRole.selectOption("ReadOnly");
  await expect(aRole).toHaveValue("ReadOnly");
  const tree = await (await openProject(first, a.headers)).json();
  expect((await request.put(`${firstPath}/documents/by-path/main.typ`, {
    headers: { ...a.headers, "x-project-content-epoch": String(tree.content_epoch) },
    data: { content: "= A read-only user cannot write" },
  })).status()).toBe(403);
  expect((await openProject(first, a.headers)).status()).toBe(200);

  await page.getByRole("button", { name: `Remove individual grant for ${a.email}`, exact: true }).click();
  await expect(aRole).toHaveCount(0);
  expect((await openProject(first, a.headers)).status()).toBe(403);

  await openAccess(second);
  await expect(page.getByRole("combobox", { name: `Individual permission for ${b.email}`, exact: true })).toHaveValue("ReadWrite");
});
