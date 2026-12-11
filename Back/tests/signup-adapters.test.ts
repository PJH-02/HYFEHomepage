import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const adapterSource = readFileSync(fileURLToPath(new URL("../src/lib/frontend/adapters.js", import.meta.url)), "utf8");

class DomClassList {
  private readonly names = new Set<string>();
  add(...values: string[]) { for (const value of values) this.names.add(value); }
  remove(...values: string[]) { for (const value of values) this.names.delete(value); }
  toggle(value: string, force?: boolean) {
    const next = force === undefined ? !this.names.has(value) : force;
    if (next) this.names.add(value); else this.names.delete(value);
    return next;
  }
  contains(value: string) { return this.names.has(value); }
}

class DomElement {
  readonly classList = new DomClassList();
  readonly dataset: Record<string, string> = {};
  readonly attributes: Record<string, string> = {};
  readonly listeners: Record<string, Array<(event: Record<string, unknown>) => unknown>> = {};
  readonly children: DomElement[] = [];
  readonly fields: Record<string, DomElement> = {};
  parent: DomElement | null = null;
  value = "";
  type = "text";
  checked = false;
  disabled = false;
  hidden = false;
  textContent = "";
  innerHTML = "";

  constructor(readonly tag: string, public id = "") {}

  addEventListener(type: string, listener: (event: Record<string, unknown>) => unknown) {
    (this.listeners[type] ??= []).push(listener);
  }

  async dispatch(type: string, detail: Record<string, unknown> = {}) {
    const event = { preventDefault: () => {}, target: this, ...detail };
    return Promise.all((this.listeners[type] ?? []).map((listener) => listener(event)));
  }

  setAttribute(name: string, value: string) { this.attributes[name] = String(value); }
  getAttribute(name: string) { return this.attributes[name] ?? null; }

  append(child: DomElement) { child.parent = this; this.children.push(child); }
  replaceChildren(...nodes: DomElement[]) { this.children.splice(0, this.children.length, ...nodes.map((node) => { node.parent = this; return node; })); }

  closest(selector: string) {
    let node: DomElement | null = this;
    while (node) { if (node.matches(selector)) return node; node = node.parent; }
    return null;
  }

  private matchesOne(selector: string) {
    if (selector.startsWith("[data-f=")) return this.dataset.f === selector.slice(selector.indexOf('"') + 1, selector.lastIndexOf('"'));
    if (selector === "[data-pw]") return this.dataset.pw !== undefined;
    if (selector.endsWith(":not([type=checkbox])")) return this.tag === selector.split(":")[0] && this.type !== "checkbox";
    if (selector.startsWith(".")) return this.classList.contains(selector.slice(1));
    if (/^[a-z]+$/.test(selector)) return this.tag === selector;
    return false;
  }

  matches(selector: string) { return selector.split(",").some((part) => this.matchesOne(part.trim())); }

  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }

  querySelectorAll(selector: string) {
    if (selector.startsWith("[data-f=")) {
      const name = selector.slice(selector.indexOf('"') + 1, selector.lastIndexOf('"'));
      return this.fields[name] ? [this.fields[name]] : [];
    }
    const found: DomElement[] = [];
    const walk = (node: DomElement) => {
      for (const child of node.children) { if (child.matches(selector)) found.push(child); walk(child); }
    };
    walk(this);
    return found;
  }
}

function response(payload: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function createEnvironment(bootstrap: Record<string, unknown> = { latestCohort: 39 }) {
  const state = { fetchImpl: async (_url: string, _options: unknown) => response({}), calls: [] as Array<{ url: string; options: unknown }> };
  const alertCalls: string[] = [];
  const all: DomElement[] = [];
  const byId = new Map<string, DomElement>();
  const register = (element: DomElement) => {
    if (!all.includes(element)) all.push(element);
    if (element.id) byId.set(element.id, element);
    return element;
  };
  const make = (tag = "div", id = "") => register(new DomElement(tag, id));
  const document = {
    body: make("body"),
    head: make("head"),
    documentElement: { style: { setProperty: () => {} } },
    getElementById: (id: string) => byId.get(id) ?? null,
    querySelector: (selector: string) => all.find((element) => element.matches(selector)) ?? null,
    querySelectorAll: (selector: string) => all.filter((element) => element.matches(selector)),
    addEventListener: () => {},
    createElement: (tag: string) => make(tag),
  };
  const location = { pathname: "/", search: "", href: "http://localhost/", origin: "http://localhost", assign: vi.fn(), replace: vi.fn() };
  const sandbox: Record<string, unknown> = {
    window: { __HYFE_BOOTSTRAP: bootstrap, alert: (message: string) => alertCalls.push(message) },
    document,
    location,
    fetch: async (url: string, options: unknown) => { state.calls.push({ url, options }); return state.fetchImpl(url, options); },
    URL,
    URLSearchParams,
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(adapterSource, sandbox);
  return { document, location, state, sandbox, alertCalls, make, register };
}

function addField(form: DomElement, name: string, help?: string) {
  const field = new DomElement("div");
  field.dataset.f = name;
  field.classList.add("field");
  const helper = new DomElement("p");
  helper.classList.add("field__helper");
  if (help !== undefined) helper.dataset.help = help;
  helper.hidden = !help;
  helper.textContent = help ?? "";
  field.append(helper);
  form.fields[name] = field;
  form.append(field);
  return { field, helper };
}

function addControl(form: DomElement, name: string, tag: "input" | "select", id: string, type = "text", help?: string) {
  const entry = addField(form, name, help);
  const control = new DomElement(tag, id);
  control.type = type;
  entry.field.append(control);
  return { ...entry, control };
}

function addPasswordToggle(field: DomElement, id: string) {
  const button = new DomElement("button");
  button.classList.add("field__trail-btn");
  button.dataset.pw = id;
  const use = new DomElement("use");
  button.append(use);
  field.append(button);
  return button;
}

function setupSignup() {
  const env = createEnvironment();
  const { document } = env;
  const signup = new DomElement("form", "signupForm");
  (document as unknown as { body: DomElement }).body.append(signup);
  const suName = addControl(signup, "suName", "input", "suName", "text", undefined);
  const suGen = addControl(signup, "suGen", "select", "suGen");
  const suTeam = addControl(signup, "suTeam", "select", "suTeam");
  const suId = addControl(signup, "suId", "input", "suId", "text", "영문 · 숫자 4~16자. 가입 후 바꿀 수 없습니다.");
  const suPw = addControl(signup, "suPw", "input", "suPw", "password", "영문 · 숫자를 섞어 8자 이상");
  const suPw2 = addControl(signup, "suPw2", "input", "suPw2", "password", "");
  const suMail = addControl(signup, "suMail", "input", "suMail", "email", "아이디 · 비밀번호를 찾을 때 이 주소로 메일을 보냅니다.");
  const suPwToggle = addPasswordToggle(suPw.field, "suPw");
  const suPw2Toggle = addPasswordToggle(suPw2.field, "suPw2");
  const suIdCheck = new DomElement("button", "suIdCheck");
  suIdCheck.classList.add("auth-check");
  suId.field.append(suIdCheck);
  const suAgree = new DomElement("input", "suAgree");
  suAgree.type = "checkbox";
  const suPublicConsent = new DomElement("input", "suPublicConsent");
  suPublicConsent.type = "checkbox";
  const suAgreeErr = new DomElement("p", "suAgreeErr");
  const suResult = new DomElement("div", "suResult");
  const authSubmit = new DomElement("button");
  authSubmit.classList.add("auth-submit");
  signup.append(suAgree);
  signup.append(suPublicConsent);
  signup.append(suAgreeErr);
  signup.append(authSubmit);
  signup.append(suResult);

  const login = new DomElement("form", "loginForm");
  const lgId = addControl(login, "lgId", "input", "lgId");
  const lgPw = addControl(login, "lgPw", "input", "lgPw", "password");
  const lgPwToggle = addPasswordToggle(lgPw.field, "lgPw");
  const lgKeep = new DomElement("input", "lgKeep");
  lgKeep.type = "checkbox";
  const loginGate = new DomElement("p", "loginGate");
  loginGate.append(new DomElement("span"));
  const loginResult = new DomElement("div", "loginResult");
  login.append(lgKeep);
  login.append(loginGate);
  login.append(loginResult);
  (document as unknown as { body: DomElement }).body.append(login);

  const registerTree = (node: DomElement) => { env.register(node); for (const child of node.children) registerTree(child); };
  registerTree(signup);
  registerTree(login);
  (env.sandbox as { installLiveAdapters: () => void }).installLiveAdapters();
  return { ...env, signup, suName, suGen, suTeam, suId, suPw, suPw2, suMail, suIdCheck, suAgree, suPublicConsent, suAgreeErr, suResult, suPwToggle, suPw2Toggle, lgId, lgPw, lgPwToggle, lgKeep, loginResult };
}

function fillValid(account: ReturnType<typeof setupSignup>) {
  account.suName.control.value = "이회원";
  account.suGen.control.value = "39";
  account.suTeam.control.value = "IBD";
  account.suId.control.value = "newbie39";
  account.suPw.control.value = "secure1234";
  account.suPw2.control.value = "secure1234";
  account.suMail.control.value = "newbie@example.org";
  account.suAgree.checked = true;
}

describe("signup browser adapters", () => {
  it("exposes the safe return helper to both login and profile setup adapters", () => {
    const account = setupSignup();
    const safeReturnPath = account.sandbox.safeReturnPath as (input: unknown, fallback?: string) => string;
    expect(safeReturnPath("/lounge/notices?q=next")).toBe("/lounge/notices?q=next");
    expect(safeReturnPath("//outside.example/path")).toBe("/member");
    expect(safeReturnPath("/member/edit?setup=1&next=/lounge")).toBe("/member");
  });

  it("shows the ID availability helper and resets stale state when the ID changes", async () => {
    const account = setupSignup();
    account.state.fetchImpl = async () => response({ ok: true, available: true });
    account.suId.control.value = "newbie39";
    await account.suIdCheck.dispatch("click");
    expect(account.suId.field.classList.contains("is-ok")).toBe(true);
    expect(account.suId.helper.hidden).toBe(false);
    expect(account.suId.helper.textContent).toBe("쓸 수 있는 아이디입니다.");

    account.suId.control.value = "newbie40";
    await account.suId.control.dispatch("input");
    expect(account.suId.field.classList.contains("is-ok")).toBe(false);
    expect(account.suId.helper.hidden).toBe(false);
    expect(account.suId.helper.textContent).toContain("영문 · 숫자 4~16자");
  });

  it("sends optional public-profile consent as a boolean and defaults unchecked to false", async () => {
    for (const selected of [false, true]) {
      const account = setupSignup();
      fillValid(account);
      account.suPublicConsent.checked = selected;
      account.state.fetchImpl = async (url) => {
        if (url.includes("/api/auth/check-login-id")) return response({ ok: true, available: true });
        return response({ ok: true, application: { id: "application-id", loginId: "newbie39", status: "PENDING" } });
      };
      await account.suIdCheck.dispatch("click");
      await account.signup.dispatch("submit");
      const signupCall = account.state.calls.find((call) => call.url.includes("/api/auth/signup"));
      expect(JSON.parse(String((signupCall?.options as { body?: unknown } | undefined)?.body)).publicConsent).toBe(selected);
    }
  });

  it("ignores stale in-flight ID checks after an edit", async () => {
    const account = setupSignup();
    let resolveFirst: ((value: ReturnType<typeof response>) => void) | undefined;
    account.state.fetchImpl = () => new Promise<ReturnType<typeof response>>((resolve) => { resolveFirst = resolve; });
    account.suId.control.value = "first123";
    const pending = account.suIdCheck.dispatch("click");
    account.suId.control.value = "second12";
    await account.suId.control.dispatch("input");
    resolveFirst?.(response({ ok: true, available: true }));
    await pending;
    expect(account.suId.field.classList.contains("is-ok")).toBe(false);
    expect(account.suId.helper.textContent).not.toBe("쓸 수 있는 아이디입니다.");
  });

  it("clears a previously checked ID when a later check fails", async () => {
    const account = setupSignup();
    let call = 0;
    account.state.fetchImpl = async () => {
      call += 1;
      if (call === 1) return response({ ok: true, available: true });
      throw new Error("아이디를 확인하지 못했습니다.");
    };
    account.suId.control.value = "newbie39";
    await account.suIdCheck.dispatch("click");
    await account.suIdCheck.dispatch("click");
    expect(account.suId.field.classList.contains("is-error")).toBe(true);
    fillValid(account);
    account.suId.control.value = "newbie39";
    account.state.fetchImpl = async () => response({ ok: true, message: "ok" });
    await account.signup.dispatch("submit");
    expect(account.state.calls.filter((call) => call.url.includes("/api/auth/signup"))).toHaveLength(0);
  });

  it("restores password visibility toggles without duplicate handlers", async () => {
    const account = setupSignup();
    await account.suPwToggle.dispatch("click");
    expect(account.suPw.control.type).toBe("text");
    expect(account.suPwToggle.getAttribute("aria-label")).toBe("비밀번호 숨기기");
    expect(account.suPwToggle.getAttribute("aria-pressed")).toBe("true");
    await account.suPwToggle.dispatch("click");
    expect(account.suPw.control.type).toBe("password");
    expect(account.suPwToggle.getAttribute("aria-label")).toBe("비밀번호 보기");
    expect(account.suPwToggle.getAttribute("aria-pressed")).toBe("false");

    await account.lgPwToggle.dispatch("click");
    expect(account.lgPw.control.type).toBe("text");

    (account.sandbox as { installLiveAdapters: () => void }).installLiveAdapters();
    await account.suPwToggle.dispatch("click");
    expect(account.suPw.control.type).toBe("text");
  });

  it("shows live password rule warning on input/blur and clears it when valid", async () => {
    const account = setupSignup();
    for (const bad of ["123456", "abcdefgh", "12345678"]) {
      account.suPw.control.value = bad;
      await account.suPw.control.dispatch("input");
      expect(account.suPw.field.classList.contains("is-error")).toBe(true);
      expect(account.suPw.helper.hidden).toBe(false);
      expect(account.suPw.helper.textContent).toBe("영문 · 숫자를 섞어 8자 이상 입력하세요.");
    }

    account.suPw.control.value = "abc12345";
    await account.suPw.control.dispatch("blur");
    expect(account.suPw.field.classList.contains("is-error")).toBe(false);
    expect(account.suPw.helper.hidden).toBe(false);
    expect(account.suPw.helper.textContent).toBe("영문 · 숫자를 섞어 8자 이상");
  });

  it("shows live password confirmation mismatch inline and clears it without alerts", async () => {
    const account = setupSignup();
    account.suPw.control.value = "abc12345";
    account.suPw2.control.value = "abc12346";
    await account.suPw2.control.dispatch("input");
    expect(account.suPw2.field.classList.contains("is-error")).toBe(true);
    expect(account.suPw2.helper.hidden).toBe(false);
    expect(account.suPw2.helper.textContent).toBe("비밀번호가 서로 다릅니다.");

    account.suPw2.control.value = "abc12345";
    await account.suPw2.control.dispatch("blur");
    expect(account.suPw2.field.classList.contains("is-error")).toBe(false);
    expect(account.suPw2.helper.hidden).toBe(true);
    expect(account.suPw2.control.value).toBe("abc12345");
    expect(account.alertCalls).toHaveLength(0);
  });

  it("maps server fieldErrors onto existing helpers without a popup", async () => {
    const account = setupSignup();
    fillValid(account);
    account.state.fetchImpl = async (url) => {
      if (url.includes("/api/auth/check-login-id")) return response({ ok: true, available: true });
      return response({ ok: false, message: "입력 내용을 확인하세요.", errors: ["이메일 주소를 확인하세요.", "비밀번호를 확인하세요."], fieldErrors: { email: "이메일 주소를 확인하세요.", password: "비밀번호를 확인하세요." } }, 400);
    };
    await account.suIdCheck.dispatch("click");
    await account.signup.dispatch("submit");
    expect(account.suMail.field.classList.contains("is-error")).toBe(true);
    expect(account.suMail.helper.textContent).toBe("이메일 주소를 확인하세요.");
    expect(account.suPw.field.classList.contains("is-error")).toBe(true);
    expect(account.suPw.helper.textContent).toBe("비밀번호를 확인하세요.");
    expect(account.suResult.hidden).toBe(false);
    expect(account.suResult.textContent).toBe("입력 내용을 확인하세요.");
    expect(account.alertCalls).toHaveLength(0);
  });

  it("shows a safe inline message for unexpected signup failures", async () => {
    const account = setupSignup();
    fillValid(account);
    account.state.fetchImpl = async (url) => {
      if (url.includes("/api/auth/check-login-id")) return response({ ok: true, available: true });
      return response({ ok: false, message: "가입 신청을 처리하지 못했습니다." }, 500);
    };
    await account.suIdCheck.dispatch("click");
    await account.signup.dispatch("submit");
    expect(account.suResult.hidden).toBe(false);
    expect(account.suResult.textContent).toBe("가입 신청을 처리하지 못했습니다.");
    expect(account.alertCalls).toHaveLength(0);
  });

  it.each([
    ["ok false", { ok: false, application: { id: "valid-id", loginId: "newbie39", status: "PENDING" } }],
    ["missing receipt", { ok: true, message: "가입 신청 완료" }],
    ["empty receipt", { ok: true, application: { id: "  ", loginId: "newbie39", status: "PENDING" } }],
  ])("does not report signup success for %s", async (_label, payload) => {
    const account = setupSignup();
    fillValid(account);
    account.state.fetchImpl = async (url) => url.includes("/api/auth/check-login-id")
      ? response({ ok: true, available: true }) : response(payload);
    await account.suIdCheck.dispatch("click");
    await account.signup.dispatch("submit");
    expect(account.suResult.classList.contains("is-error")).toBe(true);
    expect(account.suResult.textContent).toContain("저장");
    expect(account.signup.querySelectorAll("input:not([type=checkbox]), select, .auth-check").every((element) => !element.disabled)).toBe(true);
    expect(account.signup.querySelector(".auth-submit").disabled).toBe(false);
  });

  it("aligns client name and password bounds with the server", async () => {
    const account = setupSignup();
    fillValid(account);
    account.suName.control.value = "A";
    account.state.fetchImpl = async () => { throw new Error("should not request"); };
    await account.signup.dispatch("submit");
    expect(account.suName.helper.hidden).toBe(false);
    expect(account.suName.helper.textContent).toBe("이름은 2~20자로 입력하세요.");
    expect(account.state.calls).toHaveLength(0);

    const longPassword = "a".repeat(129) + "1";
    account.suName.control.value = "이회원";
    account.suPw.control.value = longPassword;
    account.suPw2.control.value = longPassword;
    await account.signup.dispatch("submit");
    expect(account.suPw.helper.hidden).toBe(false);
    expect(account.suPw.helper.textContent).toBe("영문 · 숫자를 섞어 8자 이상 입력하세요.");
  });
});
