// ---------------------------------------------------------------------------
// FrostDeck - Native Windows Input Addon
// ---------------------------------------------------------------------------
// Exposes SendInput-based mouse/keyboard simulation + window-query helpers
// to Node via node-addon-api. Windows-only — binding.gyp gates non-Win builds.
// ---------------------------------------------------------------------------

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <psapi.h>
#endif

#include <napi.h>
#include <string>
#include <vector>
#include <cstring>
#include <unordered_map>
#include <algorithm>

#ifdef _WIN32

// ---------------------------------------------------------------------------
// Mouse
// ---------------------------------------------------------------------------

static void MoveMouseAbs(int x, int y) {
  SetCursorPos(x, y);
}

static void SendMouseClick(int x, int y, const std::string& button, int clicks) {
  SetCursorPos(x, y);
  DWORD downFlag, upFlag;
  if (button == "right")  { downFlag = MOUSEEVENTF_RIGHTDOWN;  upFlag = MOUSEEVENTF_RIGHTUP; }
  else if (button == "middle") { downFlag = MOUSEEVENTF_MIDDLEDOWN; upFlag = MOUSEEVENTF_MIDDLEUP; }
  else { downFlag = MOUSEEVENTF_LEFTDOWN; upFlag = MOUSEEVENTF_LEFTUP; }

  for (int i = 0; i < clicks; i++) {
    INPUT input[2] = {0};
    input[0].type = INPUT_MOUSE;
    input[0].mi.dwFlags = downFlag;
    input[1].type = INPUT_MOUSE;
    input[1].mi.dwFlags = upFlag;
    SendInput(2, input, sizeof(INPUT));
    if (i < clicks - 1) Sleep(30);
  }
}

static Napi::Value SendClick(const Napi::CallbackInfo& info) {
  int x = info[0].As<Napi::Number>().Int32Value();
  int y = info[1].As<Napi::Number>().Int32Value();
  std::string button = info[2].As<Napi::String>().Utf8Value();
  int clicks = info.Length() > 3 ? info[3].As<Napi::Number>().Int32Value() : 1;
  SendMouseClick(x, y, button, clicks);
  return info.Env().Undefined();
}

static Napi::Value SendMove(const Napi::CallbackInfo& info) {
  int x = info[0].As<Napi::Number>().Int32Value();
  int y = info[1].As<Napi::Number>().Int32Value();
  int duration = info.Length() > 2 ? info[2].As<Napi::Number>().Int32Value() : 0;

  if (duration <= 0) {
    MoveMouseAbs(x, y);
  } else {
    POINT start; GetCursorPos(&start);
    int steps = std::max(10, duration / 16);
    int sleepMs = duration / steps;
    for (int i = 1; i <= steps; i++) {
      double r = (double)i / steps;
      int cx = start.x + (int)((x - start.x) * r);
      int cy = start.y + (int)((y - start.y) * r);
      SetCursorPos(cx, cy);
      Sleep(sleepMs);
    }
  }
  return info.Env().Undefined();
}

static Napi::Value SendScroll(const Napi::CallbackInfo& info) {
  std::string direction = info[0].As<Napi::String>().Utf8Value();
  int amount = info.Length() > 1 ? info[1].As<Napi::Number>().Int32Value() : 3;

  bool horizontal = (direction == "left" || direction == "right");
  int sign = (direction == "up" || direction == "right") ? 1 : -1;
  int scrollVal = sign * amount * WHEEL_DELTA;

  INPUT input = {0};
  input.type = INPUT_MOUSE;
  input.mi.dwFlags = horizontal ? MOUSEEVENTF_HWHEEL : MOUSEEVENTF_WHEEL;
  input.mi.mouseData = scrollVal;
  SendInput(1, &input, sizeof(INPUT));
  return info.Env().Undefined();
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

static void SendUnicodeChar(wchar_t ch) {
  INPUT input[2] = {0};
  input[0].type = INPUT_KEYBOARD;
  input[0].ki.wScan = ch;
  input[0].ki.dwFlags = KEYEVENTF_UNICODE;
  input[1] = input[0];
  input[1].ki.dwFlags |= KEYEVENTF_KEYUP;
  SendInput(2, input, sizeof(INPUT));
}

static Napi::Value SendText(const Napi::CallbackInfo& info) {
  std::u16string text = info[0].As<Napi::String>().Utf16Value();
  int intervalMs = info.Length() > 1 ? info[1].As<Napi::Number>().Int32Value() : 0;

  for (size_t i = 0; i < text.size(); i++) {
    SendUnicodeChar((wchar_t)text[i]);
    if (intervalMs > 0) Sleep(intervalMs);
  }
  return info.Env().Undefined();
}

// VK code lookup for named keys
static WORD LookupVK(const std::string& name) {
  std::string k = name;
  std::transform(k.begin(), k.end(), k.begin(), ::tolower);
  static const std::unordered_map<std::string, WORD> map = {
    {"enter", VK_RETURN}, {"return", VK_RETURN}, {"tab", VK_TAB},
    {"escape", VK_ESCAPE}, {"esc", VK_ESCAPE}, {"space", VK_SPACE},
    {"backspace", VK_BACK}, {"bs", VK_BACK}, {"delete", VK_DELETE}, {"del", VK_DELETE},
    {"up", VK_UP}, {"down", VK_DOWN}, {"left", VK_LEFT}, {"right", VK_RIGHT},
    {"home", VK_HOME}, {"end", VK_END}, {"pageup", VK_PRIOR}, {"pagedown", VK_NEXT},
    {"insert", VK_INSERT},
    {"f1", VK_F1}, {"f2", VK_F2}, {"f3", VK_F3}, {"f4", VK_F4},
    {"f5", VK_F5}, {"f6", VK_F6}, {"f7", VK_F7}, {"f8", VK_F8},
    {"f9", VK_F9}, {"f10", VK_F10}, {"f11", VK_F11}, {"f12", VK_F12},
    {"win", VK_LWIN}, {"super", VK_LWIN}, {"meta", VK_LWIN},
    {"capslock", VK_CAPITAL}, {"numlock", VK_NUMLOCK},
    {"printscreen", VK_SNAPSHOT}, {"prtsc", VK_SNAPSHOT},
  };
  auto it = map.find(k);
  if (it != map.end()) return it->second;
  if (k.length() == 1) {
    char c = (char)toupper(k[0]);
    if (c >= 'A' && c <= 'Z') return (WORD)c;
    if (c >= '0' && c <= '9') return (WORD)c;
  }
  return 0;
}

static void KeyDown(WORD vk) {
  INPUT in = {0};
  in.type = INPUT_KEYBOARD;
  in.ki.wVk = vk;
  SendInput(1, &in, sizeof(INPUT));
}

static void KeyUp(WORD vk) {
  INPUT in = {0};
  in.type = INPUT_KEYBOARD;
  in.ki.wVk = vk;
  in.ki.dwFlags = KEYEVENTF_KEYUP;
  SendInput(1, &in, sizeof(INPUT));
}

static Napi::Value SendKeyCombo(const Napi::CallbackInfo& info) {
  std::string combo = info[0].As<Napi::String>().Utf8Value();

  // Split on +
  std::vector<std::string> parts;
  std::string cur;
  for (char c : combo) {
    if (c == '+') { if (!cur.empty()) parts.push_back(cur); cur.clear(); }
    else cur += c;
  }
  if (!cur.empty()) parts.push_back(cur);

  std::vector<WORD> modifiers;
  WORD mainKey = 0;
  for (auto& p : parts) {
    std::string lp = p;
    std::transform(lp.begin(), lp.end(), lp.begin(), ::tolower);
    if (lp == "ctrl" || lp == "control") modifiers.push_back(VK_CONTROL);
    else if (lp == "shift") modifiers.push_back(VK_SHIFT);
    else if (lp == "alt") modifiers.push_back(VK_MENU);
    else if (lp == "win" || lp == "super" || lp == "meta") modifiers.push_back(VK_LWIN);
    else mainKey = LookupVK(lp);
  }

  for (auto vk : modifiers) KeyDown(vk);
  if (mainKey) { KeyDown(mainKey); KeyUp(mainKey); }
  for (auto it = modifiers.rbegin(); it != modifiers.rend(); ++it) KeyUp(*it);

  return info.Env().Undefined();
}

// ---------------------------------------------------------------------------
// Window queries (for window-relative anchoring)
// ---------------------------------------------------------------------------

static Napi::Value GetForegroundWindowInfo(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  Napi::Object result = Napi::Object::New(env);

  HWND hwnd = GetForegroundWindow();
  if (!hwnd) { return env.Null(); }

  // Title
  wchar_t titleBuf[512];
  int titleLen = GetWindowTextW(hwnd, titleBuf, 512);
  std::u16string title(titleBuf, titleBuf + titleLen);
  result.Set("title", Napi::String::New(env, (const char16_t*)title.data(), title.size()));

  // Rect (window rect)
  RECT wr; GetWindowRect(hwnd, &wr);
  Napi::Object rect = Napi::Object::New(env);
  rect.Set("x", wr.left);
  rect.Set("y", wr.top);
  rect.Set("w", wr.right - wr.left);
  rect.Set("h", wr.bottom - wr.top);
  result.Set("rect", rect);

  // Client rect (useful for relative coords)
  RECT cr; GetClientRect(hwnd, &cr);
  POINT origin = {0, 0}; ClientToScreen(hwnd, &origin);
  Napi::Object clientRect = Napi::Object::New(env);
  clientRect.Set("x", origin.x);
  clientRect.Set("y", origin.y);
  clientRect.Set("w", cr.right - cr.left);
  clientRect.Set("h", cr.bottom - cr.top);
  result.Set("clientRect", clientRect);

  // Process name
  DWORD pid = 0;
  GetWindowThreadProcessId(hwnd, &pid);
  HANDLE proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, FALSE, pid);
  if (proc) {
    wchar_t procBuf[MAX_PATH] = {0};
    DWORD size = MAX_PATH;
    if (QueryFullProcessImageNameW(proc, 0, procBuf, &size)) {
      std::u16string procName(procBuf, procBuf + size);
      result.Set("processPath", Napi::String::New(env, (const char16_t*)procName.data(), procName.size()));
      // Base name
      size_t slash = procName.find_last_of(u'\\');
      std::u16string base = (slash == std::u16string::npos) ? procName : procName.substr(slash + 1);
      result.Set("processName", Napi::String::New(env, (const char16_t*)base.data(), base.size()));
    }
    CloseHandle(proc);
  }

  return result;
}

struct FindWindowCtx {
  std::wstring processName;
  std::wstring title;
  HWND found = nullptr;
};

static BOOL CALLBACK FindWindowCb(HWND hwnd, LPARAM lParam) {
  if (!IsWindowVisible(hwnd)) return TRUE;
  auto* ctx = reinterpret_cast<FindWindowCtx*>(lParam);

  // Match process name
  if (!ctx->processName.empty()) {
    DWORD pid = 0;
    GetWindowThreadProcessId(hwnd, &pid);
    HANDLE proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
    if (proc) {
      wchar_t procBuf[MAX_PATH] = {0};
      DWORD size = MAX_PATH;
      if (QueryFullProcessImageNameW(proc, 0, procBuf, &size)) {
        std::wstring full(procBuf);
        size_t slash = full.find_last_of(L'\\');
        std::wstring base = (slash == std::wstring::npos) ? full : full.substr(slash + 1);
        std::transform(base.begin(), base.end(), base.begin(), ::towlower);
        if (base.find(ctx->processName) != std::wstring::npos) {
          ctx->found = hwnd;
          CloseHandle(proc);
          return FALSE;
        }
      }
      CloseHandle(proc);
    }
  }

  // Fallback: match title prefix
  if (!ctx->title.empty()) {
    wchar_t titleBuf[512];
    int n = GetWindowTextW(hwnd, titleBuf, 512);
    if (n > 0) {
      std::wstring t(titleBuf);
      if (t.find(ctx->title) != std::wstring::npos) {
        ctx->found = hwnd;
        return FALSE;
      }
    }
  }

  return TRUE;
}

static Napi::Value FindWindowByProcessOrTitle(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();

  FindWindowCtx ctx;
  if (info.Length() > 0 && info[0].IsString()) {
    std::u16string p = info[0].As<Napi::String>().Utf16Value();
    ctx.processName.assign(p.begin(), p.end());
    std::transform(ctx.processName.begin(), ctx.processName.end(), ctx.processName.begin(), ::towlower);
  }
  if (info.Length() > 1 && info[1].IsString()) {
    std::u16string t = info[1].As<Napi::String>().Utf16Value();
    ctx.title.assign(t.begin(), t.end());
  }

  EnumWindows(FindWindowCb, reinterpret_cast<LPARAM>(&ctx));
  if (!ctx.found) return env.Null();

  // Return client rect origin (like GetForegroundWindowInfo)
  Napi::Object result = Napi::Object::New(env);
  RECT wr; GetWindowRect(ctx.found, &wr);
  Napi::Object rect = Napi::Object::New(env);
  rect.Set("x", wr.left);
  rect.Set("y", wr.top);
  rect.Set("w", wr.right - wr.left);
  rect.Set("h", wr.bottom - wr.top);
  result.Set("rect", rect);

  RECT cr; GetClientRect(ctx.found, &cr);
  POINT origin = {0, 0}; ClientToScreen(ctx.found, &origin);
  Napi::Object clientRect = Napi::Object::New(env);
  clientRect.Set("x", origin.x);
  clientRect.Set("y", origin.y);
  clientRect.Set("w", cr.right - cr.left);
  clientRect.Set("h", cr.bottom - cr.top);
  result.Set("clientRect", clientRect);

  return result;
}

static Napi::Value GetPixelColor(const Napi::CallbackInfo& info) {
  int x = info[0].As<Napi::Number>().Int32Value();
  int y = info[1].As<Napi::Number>().Int32Value();

  HDC dc = GetDC(NULL);
  COLORREF c = GetPixel(dc, x, y);
  ReleaseDC(NULL, dc);

  Napi::Object result = Napi::Object::New(info.Env());
  result.Set("r", (int)GetRValue(c));
  result.Set("g", (int)GetGValue(c));
  result.Set("b", (int)GetBValue(c));
  return result;
}

static Napi::Value GetCursorPosNative(const Napi::CallbackInfo& info) {
  POINT p; GetCursorPos(&p);
  Napi::Object r = Napi::Object::New(info.Env());
  r.Set("x", p.x);
  r.Set("y", p.y);
  return r;
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

Napi::Object Init(Napi::Env env, Napi::Object exports) {
  exports.Set("sendClick", Napi::Function::New(env, SendClick));
  exports.Set("sendMove", Napi::Function::New(env, SendMove));
  exports.Set("sendScroll", Napi::Function::New(env, SendScroll));
  exports.Set("sendText", Napi::Function::New(env, SendText));
  exports.Set("sendKeyCombo", Napi::Function::New(env, SendKeyCombo));
  exports.Set("getForegroundWindow", Napi::Function::New(env, GetForegroundWindowInfo));
  exports.Set("findWindow", Napi::Function::New(env, FindWindowByProcessOrTitle));
  exports.Set("getPixelColor", Napi::Function::New(env, GetPixelColor));
  exports.Set("getCursorPos", Napi::Function::New(env, GetCursorPosNative));
  return exports;
}

NODE_API_MODULE(winput, Init)

#else  // Non-Windows — export stubs that throw

static Napi::Value NotSupported(const Napi::CallbackInfo& info) {
  Napi::Error::New(info.Env(), "winput is Windows-only").ThrowAsJavaScriptException();
  return info.Env().Undefined();
}

Napi::Object Init(Napi::Env env, Napi::Object exports) {
  exports.Set("sendClick", Napi::Function::New(env, NotSupported));
  exports.Set("sendMove", Napi::Function::New(env, NotSupported));
  exports.Set("sendScroll", Napi::Function::New(env, NotSupported));
  exports.Set("sendText", Napi::Function::New(env, NotSupported));
  exports.Set("sendKeyCombo", Napi::Function::New(env, NotSupported));
  exports.Set("getForegroundWindow", Napi::Function::New(env, NotSupported));
  exports.Set("findWindow", Napi::Function::New(env, NotSupported));
  exports.Set("getPixelColor", Napi::Function::New(env, NotSupported));
  exports.Set("getCursorPos", Napi::Function::New(env, NotSupported));
  return exports;
}

NODE_API_MODULE(winput, Init)

#endif
