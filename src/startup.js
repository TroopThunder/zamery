/* ---------- вход и регистрация ---------- */
// SHA-256 без crypto.subtle: браузер даёт crypto.subtle только на https, а сайт могут открыть и по http
function sha256Bytes(bytes){
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const l = bytes.length, withPad = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(withPad);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(withPad - 4, l * 8); dv.setUint32(withPad - 8, Math.floor(l / 0x20000000));
  const w = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < withPad; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = r(w[i-15], 7) ^ r(w[i-15], 18) ^ (w[i-15] >>> 3), s1 = r(w[i-2], 17) ^ r(w[i-2], 19) ^ (w[i-2] >>> 10); w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32), odv = new DataView(out.buffer); H.forEach((v, i) => odv.setUint32(i * 4, v)); return out;
}
async function nameToEmail(name){
  const n = name.trim().replace(/\s+/g, " ").toLowerCase().replace(/ё/g, "е");
  const data = new TextEncoder().encode(n);
  const h = (window.crypto && crypto.subtle) ? new Uint8Array(await crypto.subtle.digest("SHA-256", data)) : sha256Bytes(data);
  return "u" + [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("") + "@zamery.app";
}
const isLegacyEmail = email => /@zamery\.app$/i.test(email || "");
const isRealEmail = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !isLegacyEmail(email);
function authError(e, action){
  const c = String(e && e.code || "");
  if (c.includes("email-already-in-use")) return "Этот email уже используется. Введите другой адрес или войдите.";
  if (c.includes("invalid-email")) return "Проверьте адрес почты.";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found") || c.includes("invalid-login")) {
    return action === "link" ? "Неверный текущий пароль." : "Неверное имя, email или пароль.";
  }
  if (c.includes("weak-password")) return "Пароль должен быть не короче 6 символов.";
  if (c.includes("network")) return "Нет интернета. Проверьте связь и повторите.";
  if (c.includes("too-many-requests")) return "Слишком много попыток. Подождите пару минут.";
  if (c.includes("operation-not-allowed")) return "Вход по паролю не включён в Firebase (Authentication → Sign-in method → Email/Password).";
  return "Не удалось выполнить действие. Повторите попытку.";
}
// Для временной остановки регистрации и привязки выключите флаг и пересоберите сайт.
const emailEnrollmentEnabled = true;
const emailSpamHint = "Если письмо не пришло, проверьте папку «Спам».";
let authMode = "login";
let registrationDraft;
const registrationKey = "glixpro-email-registration";
const rememberedAccountsKey = "glixpro-remembered-accounts";
const accountSwitchKey = "glixpro-account-switch";
const activeAccountSlotKey = "glixpro-active-account-slot";
const accountSlotCount = 8;
let activeAccountSlot = 0;
try {
  const storedSlot = Number(localStorage.getItem(activeAccountSlotKey));
  if (Number.isInteger(storedSlot) && storedSlot >= 0 && storedSlot < accountSlotCount) activeAccountSlot = storedSlot;
} catch(e) {}
try { registrationDraft = JSON.parse(sessionStorage.getItem(registrationKey)); } catch(e) {}
function readRememberedAccounts(){
  try {
    const accounts = JSON.parse(localStorage.getItem(rememberedAccountsKey) || "[]");
    return Array.isArray(accounts) ? accounts.filter(account => account && typeof account.uid === "string") : [];
  } catch(e) { return []; }
}
function saveRememberedAccounts(accounts){
  try { localStorage.setItem(rememberedAccountsKey, JSON.stringify(accounts)); } catch(e) {}
}
function setActiveAccountSlot(slot){
  activeAccountSlot = slot;
  try { localStorage.setItem(activeAccountSlotKey, String(slot)); } catch(e) {}
}
function findFreeAccountSlot(){
  const accounts = readRememberedAccounts();
  const used = new Set(accounts.map(account => account.slot).filter(slot => Number.isInteger(slot)));
  used.add(activeAccountSlot);
  for (let slot = 0; slot < accountSlotCount; slot++) if (!used.has(slot)) return slot;
  return -1;
}
function reserveAccountSlot(account){
  if (Number.isInteger(account?.slot) && account.slot >= 0 && account.slot < accountSlotCount) return account.slot;
  const slot = findFreeAccountSlot();
  if (slot < 0) return -1;
  saveRememberedAccounts(readRememberedAccounts().map(item => item.uid === account.uid ? {...item, slot, hasSession: false} : item));
  return slot;
}
function updateAccountSession(uid, hasSession, slot = activeAccountSlot){
  if (!uid) return;
  const accounts = readRememberedAccounts();
  if (!accounts.some(account => account.uid === uid)) return;
  saveRememberedAccounts(accounts.map(account => account.uid === uid ? {...account, slot, hasSession} : account));
}
function firebaseSessionForSlot(slot){
  const appName = slot === 0 ? "[DEFAULT]" : `glixpro-account-${slot}`;
  const existing = getApps().find(app => app.name === appName);
  const app = existing || (slot === 0 ? initializeApp(FIREBASE_CONFIG) : initializeApp(FIREBASE_CONFIG, appName));
  const sessionAuth = A.getAuth(app);
  sessionAuth.languageCode = "ru";
  let sessionFs;
  try { sessionFs = F.initializeFirestore(app, {localCache: F.persistentLocalCache({tabManager: F.persistentMultipleTabManager()})}); }
  catch(e) { sessionFs = F.getFirestore(app); }
  return {app, auth: sessionAuth, fs: sessionFs};
}
async function clearAccountSession(slot, expectedUid){
  if (!Number.isInteger(slot) || slot < 0 || slot >= accountSlotCount) return;
  try {
    const session = firebaseSessionForSlot(slot);
    if (typeof session.auth.authStateReady === "function") await session.auth.authStateReady();
    if (!expectedUid || session.auth.currentUser?.uid === expectedUid) await A.signOut(session.auth);
  } catch(e) {}
}
function rememberAccount(user, identifier, displayName){
  if (!user || !user.uid) return;
  let accounts = readRememberedAccounts();
  const previous = accounts.find(account => account.uid === user.uid);
  for (const duplicate of accounts.filter(account => account.uid === user.uid && account.slot !== activeAccountSlot)) {
    void clearAccountSession(duplicate.slot, user.uid);
  }
  const previousSlotUsers = accounts.filter(account => account.uid !== user.uid && account.slot === activeAccountSlot);
  if (previousSlotUsers.length) {
    accounts = accounts.map(account => account.slot === activeAccountSlot && account.uid !== user.uid
      ? {...account, slot: null, hasSession: false} : account);
  }
  const email = user.email || previous?.email || "";
  const account = {
    uid: user.uid,
    email,
    identifier: isRealEmail(email) ? email : (identifier || previous?.identifier || displayName || ""),
    name: displayName || previous?.name || user.displayName || "",
    slot: activeAccountSlot,
    hasSession: true
  };
  saveRememberedAccounts([account, ...accounts.filter(item => item.uid !== user.uid)].slice(0, accountSlotCount));
  renderRememberedAccounts();
}
function renderRememberedAccounts(){
  const list = $("rememberedAccounts");
  if (!list) return;
  list.replaceChildren();
  for (const account of readRememberedAccounts()) {
    const row = document.createElement("div");
    row.className = "remembered-account";
    const identity = document.createElement("div");
    identity.className = "remembered-account-identity";
    const name = document.createElement("strong");
    name.textContent = account.name || account.identifier || "Аккаунт";
    const detail = document.createElement("span");
    detail.textContent = account.email && !isLegacyEmail(account.email) ? account.email : "Вход по имени";
    identity.append(name, detail);
    const actions = document.createElement("div");
    actions.className = "remembered-account-actions";
    if (account.uid === myId) {
      const current = document.createElement("span");
      current.className = "empty";
      current.textContent = "Текущий";
      actions.append(current);
    } else {
      const switchButton = document.createElement("button");
      switchButton.type = "button";
      switchButton.className = "sec";
      switchButton.textContent = account.hasSession ? "Переключить" : "Войти";
      switchButton.addEventListener("click", () => beginAccountSwitch(account));
      actions.append(switchButton);
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "link";
      removeButton.textContent = "Убрать";
      removeButton.setAttribute("aria-label", `Убрать ${account.name || account.identifier} из списка`);
      removeButton.addEventListener("click", async () => {
        await clearAccountSession(account.slot, account.uid);
        saveRememberedAccounts(readRememberedAccounts().filter(item => item.uid !== account.uid));
        renderRememberedAccounts();
      });
      actions.append(removeButton);
    }
    row.append(identity, actions);
    list.append(row);
  }
}
async function beginAccountSwitch(account){
  try {
    if (!account) {
      const slot = findFreeAccountSlot();
      if (slot < 0) { showAccountMessage("accountsMsg", "Сохранено 8 аккаунтов. Уберите один из списка, чтобы добавить другой."); return; }
      sessionStorage.setItem(accountSwitchKey, JSON.stringify({intent: "add", slot}));
      setActiveAccountSlot(slot);
      location.reload();
      return;
    }
    if (account.uid === myId) return;
    const slot = reserveAccountSlot(account);
    if (slot < 0) { showAccountMessage("accountsMsg", "Нет свободного места для этого аккаунта. Уберите ненужный аккаунт и повторите."); return; }
    const session = firebaseSessionForSlot(slot);
    if (typeof session.auth.authStateReady === "function") await session.auth.authStateReady();
    if (account.hasSession && session.auth.currentUser?.uid === account.uid) {
      sessionStorage.removeItem(accountSwitchKey);
      setActiveAccountSlot(slot);
      location.reload();
      return;
    }
    if (session.auth.currentUser) await A.signOut(session.auth);
    updateAccountSession(account.uid, false, slot);
    sessionStorage.setItem(accountSwitchKey, JSON.stringify({...account, slot, intent: "login"}));
    setActiveAccountSlot(slot);
    location.reload();
  } catch(e) {
    showAccountMessage("accountsMsg", "Не удалось переключить аккаунт. Повторите попытку.");
  }
}
function saveRegistrationDraft(draft){
  registrationDraft = draft;
  try {
    if (draft) sessionStorage.setItem(registrationKey, JSON.stringify(draft));
    else sessionStorage.removeItem(registrationKey);
  } catch(e) {}
}
function setAuthMode(m){
  if (m === "reg" && !emailEnrollmentEnabled) m = "login";
  const reset = m === "reset", reg = m === "reg";
  authMode = m;
  $("aLogin").setAttribute("aria-selected", m === "login"); $("aReg").setAttribute("aria-selected", m === "reg");
  $("authTitle").textContent = reset ? "Восстановление пароля" : reg ? "Регистрация" : "Вход";
  $("aGo").textContent = reset ? "Отправить ссылку" : reg ? "Зарегистрироваться" : "Войти";
  $("aNameLabel").textContent = reset ? "Привязанный email" : reg ? "Имя и фамилия" : "Имя и фамилия или email";
  $("aName").type = reset ? "email" : "text";
  $("aName").autocomplete = reset ? "email" : reg ? "name" : "username";
  $("aName").placeholder = reset ? "ivan@example.com" : reg ? "Например, Иван Петров" : "";
  $("aTabs").classList.toggle("hidden", reset || !emailEnrollmentEnabled);
  $("aEmailWrap").classList.toggle("hidden", !reg);
  $("aPassWrap").classList.toggle("hidden", reset);
  $("aPass2Wrap").classList.toggle("hidden", !reg);
  $("aReset").classList.toggle("hidden", m !== "login");
  $("aBack").classList.toggle("hidden", !reset);
  $("aPass").autocomplete = reg ? "new-password" : "current-password";
  $("aPass").value = $("aPass2").value = "";
  $("aHint").textContent = reset ? "Если почта ещё не привязана, обратитесь к администратору." :
    reg ? "Подтвердите email, затем дождитесь доступа от руководителя. Пароль — от 6 символов." :
      "После привязки почты входите по email. Для аккаунта без почты используйте имя и фамилию.";
  $("aMsg").textContent = "";
}
$("aLogin").onclick = () => setAuthMode("login");
$("aReg").onclick = () => setAuthMode("reg");
$("aReset").onclick = () => {
  const email = $("aName").value.trim();
  $("aName").value = isRealEmail(email) ? email : "";
  setAuthMode("reset");
  $("aName").focus();
};
$("aBack").onclick = () => { setAuthMode("login"); $("aName").focus(); };
$("aForm").onsubmit = async e => {
  e.preventDefault();
  const mode = authMode, pass = $("aPass").value;
  const entered = $("aName").value.trim(), name = entered.replace(/\s+/g, " ");
  const email = (mode === "reg" ? $("aEmail").value.trim() : entered).toLowerCase();
  const msg = $("aMsg"); msg.textContent = "";
  if (mode === "reg" && (name.length < 2 || name.length > 60)) { msg.textContent = "Введите имя и фамилию (от 2 до 60 символов)."; return; }
  if (mode !== "login" && !isRealEmail(email)) { msg.textContent = "Введите полный адрес почты."; return; }
  if (mode === "login" && !entered) { msg.textContent = "Введите имя и фамилию или email."; return; }
  if (mode !== "reset" && pass.length < 6) { msg.textContent = "Пароль должен быть не короче 6 символов."; return; }
  if (mode === "reg" && pass !== $("aPass2").value) { msg.textContent = "Пароли не совпадают."; return; }
  const controls = ["aGo", "aLogin", "aReg", "aReset", "aBack"].map($);
  if ($("aGo").disabled) return;
  controls.forEach(button => { button.disabled = true; });
  try {
    if (mode === "reset") {
      try { await A.sendPasswordResetEmail(auth, email); }
      catch(error) { if (error.code !== "auth/user-not-found") throw error; }
      msg.textContent = `Если к этому адресу привязан аккаунт, на почту придёт ссылка для сброса пароля. ${emailSpamHint}`;
    } else if (mode === "login") {
      const credential = await A.signInWithEmailAndPassword(auth, isRealEmail(email) ? email : await nameToEmail(name), pass);
      rememberAccount(credential.user, entered);
      try { sessionStorage.removeItem(accountSwitchKey); } catch(e) {}
    } else {
      const cred = await A.createUserWithEmailAndPassword(auth, email, pass);
      rememberAccount(cred.user, email, name);
      try { sessionStorage.removeItem(accountSwitchKey); } catch(e) {}
      saveRegistrationDraft({uid: cred.user.uid, name});
      await createRegistrationProfile(cred.user);
    }
  } catch(error) { msg.textContent = authError(error); }
  finally { controls.forEach(button => { button.disabled = false; }); }
};

function showAccountMessage(id, message){
  $(id).textContent = message;
  $(id).classList.toggle("hidden", !message);
}
let creatingProfile = false;
async function createRegistrationProfile(user){
  if (!user || creatingProfile || registrationDraft?.uid !== user.uid) return;
  creatingProfile = true;
  $("waitRetryProfile").disabled = true;
  showAccountMessage("waitMsg", "");
  try {
    const ref = F.doc(fs, "users", user.uid);
    const name = registrationDraft.name;
    await F.runTransaction(fs, async tx => {
      if (!(await tx.get(ref)).exists()) {
        tx.set(ref, {name, roles: [], approved: false, created: Date.now(), emailPending: true});
        tx.set(F.doc(fs, "objectAssignments", user.uid), {objectIds: []});
      }
    });
    saveRegistrationDraft(null);
    try {
      if (!user.emailVerified) await A.sendEmailVerification(user);
    } catch(e) {
      showAccountMessage("waitMsg", "Не удалось отправить письмо. Нажмите «Отправить письмо ещё раз».");
    }
  } catch(e) {
    showAccountMessage("waitMsg", "Не удалось сохранить профиль. Нажмите «Завершить регистрацию», чтобы повторить.");
  } finally {
    creatingProfile = false;
    $("waitRetryProfile").disabled = false;
    if (!me && registrationDraft?.uid === user.uid) gate();
  }
}
$("waitRetryProfile").onclick = () => createRegistrationProfile(auth.currentUser);

async function confirmRegistrationEmail(user){
  await A.reload(user);
  if (!user.emailVerified || !isRealEmail(user.email || "")) {
    showAccountMessage("waitMsg", "Откройте ссылку из письма и нажмите «Я подтвердил почту» ещё раз.");
    return;
  }
  await A.getIdToken(user, true);
  const profileRef = F.doc(fs, "users", user.uid), ownerRef = F.doc(fs, "config/owner");
  await F.runTransaction(fs, async tx => {
    const profile = await tx.get(profileRef);
    if (profile.data()?.emailPending !== true) return;
    const owner = await tx.get(ownerRef);
    if (!owner.exists()) tx.set(ownerRef, {uid: user.uid, at: Date.now()});
    tx.update(profileRef, {emailPending: false});
  });
}
async function runEmailCheck(action){
  const user = auth.currentUser;
  if (!user || $("waitCheckEmail").disabled) return;
  $("waitCheckEmail").disabled = $("waitResendEmail").disabled = true;
  showAccountMessage("waitMsg", "");
  try { await action(user); }
  catch(e) { showAccountMessage("waitMsg", authError(e)); }
  finally { $("waitCheckEmail").disabled = $("waitResendEmail").disabled = false; }
}
$("waitCheckEmail").onclick = () => runEmailCheck(confirmRegistrationEmail);
$("waitResendEmail").onclick = () => runEmailCheck(async user => {
  await A.sendEmailVerification(user);
  showAccountMessage("waitMsg", "Письмо отправлено.");
});

$("editName").onclick = () => {
  $("newName").value = me?.name || "";
  $("nameForm").classList.remove("hidden");
  $("newName").focus();
};
$("cancelName").onclick = () => $("nameForm").classList.add("hidden");
$("nameForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("newName").value.trim();
  if (!name) { $("newName").focus(); return; }
  try {
    await F.updateDoc(F.doc(fs, "users", myId), {name});
    $("nameForm").classList.add("hidden");
    showAccountMessage("profileMsg", isLegacyEmail(auth.currentUser.email) ? "Имя сохранено. Для входа используйте прежний логин." : "Имя сохранено.");
  } catch(e) { showAccountMessage("profileMsg", "Не удалось сохранить имя. " + errMsg(e)); }
};
let cropImage = null, avatarRequest = 0, dragPoint = null;
function closeCrop(){
  avatarRequest++;
  cropImage = dragPoint = null;
  $("cropEditor").classList.add("hidden");
}
function cropSide(){
  return Math.min(cropImage.width, cropImage.height) / Number($("cropZoom").value);
}
function drawCrop(){
  if (!cropImage) return;
  const side = cropSide();
  const x = (cropImage.width-side) * (Number($("cropX").value)+1)/2;
  const y = (cropImage.height-side) * (Number($("cropY").value)+1)/2;
  const ctx = $("cropView").getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0,0,256,256);
  ctx.drawImage(cropImage,x,y,side,side,0,0,256,256);
}
for (const id of ["cropZoom","cropX","cropY"]) $(id).oninput = drawCrop;
$("cropView").onpointerdown = e => {
  if (!cropImage) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  dragPoint = [e.clientX,e.clientY];
};
$("cropView").onpointermove = e => {
  if (!cropImage || !dragPoint || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
  const side = cropSide(), scale = 2*side/e.currentTarget.clientWidth;
  for (const [id,delta,space] of [["cropX",e.clientX-dragPoint[0],cropImage.width-side],["cropY",e.clientY-dragPoint[1],cropImage.height-side]]){
    if (space>0) $(id).value = Number($(id).value)-delta*scale/space;
  }
  dragPoint = [e.clientX,e.clientY]; drawCrop();
};
$("cropView").onlostpointercapture = () => { dragPoint = null; };
$("cropCancel").onclick = () => { closeCrop(); $("editAvatar").focus(); };
$("editAvatar").onclick = $("avatarPick").onclick = () => $("avatarFile").click();
$("avatarFile").onchange = async () => {
  const file = $("avatarFile").files[0];
  $("avatarFile").value = "";
  if (!file) return;
  closeCrop();
  const request = avatarRequest, url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode();
    if (request !== avatarRequest) return;
    cropImage = img;
    $("cropZoom").value = 1;
    $("cropX").value = $("cropY").value = 0;
    $("cropEditor").classList.remove("hidden"); drawCrop(); $("cropZoom").focus();
  } catch(e){ showAccountMessage("profileMsg","Не удалось открыть фото. Попробуйте JPG или PNG."); }
  finally { URL.revokeObjectURL(url); }
};
async function saveAvatar(remove){
  const controls = ["editAvatar","avatarPick","removeAvatar","cropEditor"];
  controls.forEach(id => $(id).disabled = true);
  try {
    await F.setDoc(F.doc(fs,"prefs",myId),{avatar:remove ? F.deleteField() : $("cropView").toDataURL("image/jpeg",0.86)},{merge:true});
    closeCrop(); $("editAvatar").focus();
    showAccountMessage("profileMsg", remove ? "Фото удалено." : "Фото сохранено.");
  } catch(e){ showAccountMessage("profileMsg","Не удалось сохранить изменения. Попробуйте ещё раз."); }
  finally { controls.forEach(id => $(id).disabled = false); }
}
$("cropSave").onclick = () => { if (cropImage) saveAvatar(false); };
$("removeAvatar").onclick = () => { if (confirm("Удалить фото профиля?")) saveAvatar(true); };
function renderAvatar(avatar){
  const valid = typeof avatar === "string" && avatar.startsWith("data:image/jpeg;base64,");
  for (const [photo,initial] of [["avatarImage","avatarInitial"],["menuPhoto","menuInitial"]]){
    if (valid) $(photo).src = avatar; else $(photo).removeAttribute("src");
    $(photo).classList.toggle("hidden",!valid);
    $(initial).classList.toggle("hidden",valid);
  }
  $("removeAvatar").classList.toggle("hidden",!valid);
}
function renderAccountEmail(user){
  const legacy = isLegacyEmail(user.email);
  $("accountEmail").textContent = legacy ? "Почта для входа и восстановления пароля пока не привязана." : "Email для входа: " + user.email;
  $("accountLink").classList.toggle("hidden", !emailEnrollmentEnabled);
  $("accountLink").textContent = legacy ? "Привязать почту" : "Изменить почту";
  if (!legacy) {
    $("accountForm").classList.add("hidden");
    showAccountMessage("accountMsg", "");
  }
}
$("accountLink").onclick = () => {
  const open = $("accountForm").classList.toggle("hidden") === false;
  $("accountLink").setAttribute("aria-expanded", open);
  if (open) $("accountNewEmail").focus();
  else $("accountPass").value = "";
};
$("accountForm").onsubmit = async e => {
  e.preventDefault();
  const user = auth.currentUser, button = $("accountSend");
  if (!emailEnrollmentEnabled || !user || button.disabled) return;
  const email = $("accountNewEmail").value.trim().toLowerCase();
  const pass = $("accountPass").value;
  if (!isRealEmail(email)) { showAccountMessage("accountMsg", "Введите полный адрес почты."); return; }
  if (email === user.email.toLowerCase()) { showAccountMessage("accountMsg", "Введите новый адрес почты."); return; }
  if (!pass) { showAccountMessage("accountMsg", "Введите текущий пароль."); return; }
  button.disabled = true;
  showAccountMessage("accountMsg", "");
  try {
    await A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(user.email, pass));
    await A.verifyBeforeUpdateEmail(user, email);
    $("accountPass").value = "";
    $("accountForm").classList.add("hidden");
    $("accountLink").setAttribute("aria-expanded", "false");
    showAccountMessage("accountMsg", `Письмо отправлено. Подтвердите адрес по ссылке, затем входите по email с текущим паролем. ${emailSpamHint}`);
  } catch(error) { showAccountMessage("accountMsg", authError(error, "link")); }
  finally { $("accountPass").value = ""; button.disabled = false; }
};
$("accountPassword").onclick = () => {
  const open = !$("passwordForm").classList.toggle("hidden");
  $("accountPassword").setAttribute("aria-expanded", open);
  for (const id of ["passwordCurrent", "passwordNew", "passwordRepeat"]) $(id).value = "";
  showAccountMessage("passwordMsg", "");
  if (open) $("passwordCurrent").focus();
};
$("passwordForm").onsubmit = async e => {
  e.preventDefault();
  const user = auth.currentUser, button = $("passwordSave");
  if (!user || button.disabled) return;
  const current = $("passwordCurrent").value, password = $("passwordNew").value;
  if (!current) { showAccountMessage("passwordMsg", "Введите текущий пароль."); return; }
  if (password.length < 6) { showAccountMessage("passwordMsg", "Пароль должен быть не короче 6 символов."); return; }
  if (password !== $("passwordRepeat").value) { showAccountMessage("passwordMsg", "Пароли не совпадают."); return; }
  button.disabled = true;
  showAccountMessage("passwordMsg", "");
  try {
    await A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(user.email, current));
    await A.updatePassword(user, password);
    $("passwordForm").classList.add("hidden");
    $("accountPassword").setAttribute("aria-expanded", "false");
    showAccountMessage("passwordMsg", "Пароль изменён. Используйте его при следующем входе.");
  } catch(error) { showAccountMessage("passwordMsg", authError(error, "link")); }
  finally {
    for (const id of ["passwordCurrent", "passwordNew", "passwordRepeat"]) $(id).value = "";
    button.disabled = false;
  }
};
const logout = async () => {
  updateAccountSession(myId, false);
  try { await A.signOut(auth); } catch(e) {}
  location.reload();
};
$("logoutBtn").onclick = logout; $("waitLogout").onclick = logout;
$("addAccount").onclick = () => beginAccountSwitch(null);

/* ---------- запуск ---------- */
function view(name){ window.watchAppLoad(name === "loadView"); for (const v of ["loadView", "authView", "waitView", "app"]) $(v).classList.toggle("hidden", v !== name); }
let gsubs = [], dataStarted = false, ownerKnown = false, meKnown = false, startedAsManager = false, emailCheckStarted = false;

function gate(){
  if (!ownerKnown || !meKnown) return;
  const user = auth.currentUser;
  if (!user) return;
  if (me?.emailPending === true || (!me && registrationDraft?.uid === user.uid)) {
    view("waitView");
    const pendingEmail = me?.emailPending === true;
    $("waitTitle").textContent = pendingEmail ? "Подтвердите почту" : "Завершение регистрации";
    $("waitText").textContent = pendingEmail ? `Откройте ссылку из письма, затем вернитесь сюда и нажмите «Я подтвердил почту». ${emailSpamHint}` :
      creatingProfile ? "Сохраняем данные для регистрации." : "Завершите создание профиля, чтобы получить письмо.";
    $("waitEmailControls").classList.toggle("hidden", !pendingEmail);
    $("waitRetryProfile").classList.toggle("hidden", pendingEmail || creatingProfile);
    if (pendingEmail && user.emailVerified && !emailCheckStarted) {
      emailCheckStarted = true;
      runEmailCheck(confirmRegistrationEmail);
    }
  } else if (amOwner || (me && me.approved)) {
    view("app");
    if (!dataStarted) startData();
    render();
  } else {
    view("waitView");
    $("waitTitle").textContent = me ? "Ожидает подтверждения" : "Профиль не найден";
    $("waitEmailControls").classList.add("hidden");
    $("waitRetryProfile").classList.add("hidden");
    showAccountMessage("waitMsg", "");
    $("waitText").textContent = me
      ? `${me.name}, вы зарегистрированы. Владелец должен подтвердить ваш доступ — после этого страница откроется сама.`
      : "Профиль не найден. Возможно, владелец удалил вашу учётную запись. Выйдите и зарегистрируйтесь заново.";
  }
}

let objectAssignmentIds = null, objectAssignments = {}, objectSubs = [], objectLoadGeneration = 0;
let assignmentsLoaded = false, shiftsLoaded = false;
function canCreateObject(){
  return allowed("measure") && (isManager() || objectAssignmentIds === null);
}
function watchObjects(ids){
  objectSubs.forEach(stop => stop()); objectSubs = [];
  const generation = ++objectLoadGeneration;
  objectsLoaded = false;
  if (ids) objects = objects.filter(o => ids.includes(o.id));
  if (ids && curObj && !ids.includes(curObj)) openObject(null);
  const timer = setTimeout(() => { if (generation === objectLoadGeneration && !objectsLoaded) status("База пока не отвечает — проверьте интернет."); }, 10000);
  function update(list, fromCache){
    if (generation !== objectLoadGeneration) return;
    objects = list.sort((a, b) => (b.created || 0) - (a.created || 0));
    if (!fromCache) {
      objectsLoaded = true;
      clearTimeout(timer);
      if (myShift && myShift.markAreas !== true) scheduleShiftWork(0);
      status(objects.length ? "" : ids ? "Вам пока не назначен доступный объект. Обратитесь к руководителю." :
        canCreateObject() ? "Создайте первый объект кнопкой «Новый»." : "Объектов пока нет.");
    }
    if (!objects.some(o => o.id === curObj)) {
      let saved = null; try { saved = localStorage.getItem("zamery-obj"); } catch(e) {}
      const next = objects.find(o => o.id === saved)?.id || objects[0]?.id || null;
      if (curObj !== next) { openObject(next); return; }
    }
    render();
  }
  if (ids === null) {
    objectSubs.push(F.onSnapshot(F.collection(fs, "objects"), {includeMetadataChanges: true}, q =>
      update(q.docs.map(d => ({id: d.id, ...d.data()})), q.metadata.fromCache), e => {
      clearTimeout(timer); status("Не удалось загрузить список объектов: " + errMsg(e));
    }));
    return;
  }
  if (!ids.length) { update([], false); return; }
  const snapshots = new Map();
  function publish(){
    if (snapshots.size === ids.length) {
      const current = [...snapshots.values()];
      update(current.filter(s => s?.exists()).map(s => ({id: s.id, ...s.data()})), current.some(s => s?.metadata.fromCache));
    }
  }
  for (const id of ids) objectSubs.push(F.onSnapshot(F.doc(fs, "objects", id), {includeMetadataChanges: true}, d => {
    if (d.metadata.fromCache && !d.exists()) return;
    snapshots.set(id, d); publish();
  }, () => { snapshots.set(id, null); publish(); }));
}

function startData(){
  dataStarted = true;
  db = makeDb();
  let t = "measure"; try { t = localStorage.getItem("zamery-tab") || "measure"; } catch(e) {}
  if (!TAB_TITLE[t] || (t === "admin" && !isManager())) t = "measure";
  showTab(t);
  // цены, сотрудники, смены
  gsubs.push(F.onSnapshot(F.doc(fs, "settings/prices"), d => { prices = d.exists() ? d.data() : {cut: 0, glue: 0}; pricesLoaded = true; render(); }, () => { pricesLoaded = true; }));
  gsubs.push(F.onSnapshot(F.collection(fs, "users"), q => {
    usersMap = {}; q.forEach(d => { usersMap[d.id] = d.data(); names[d.id] = d.data().name || ""; }); render();
  }, () => {}));
  startedAsManager = isManager();
  const sq = startedAsManager ? F.collection(fs, "shifts") : F.query(F.collection(fs, "shifts"), F.where("uid", "==", myId));
  // личные ставки: руководство видит все, сотрудник — только свою
  if (startedAsManager) gsubs.push(F.onSnapshot(F.collection(fs, "rates"), q => { rates = {}; q.forEach(d => rates[d.id] = d.data()); render(); }, () => {}));
  else gsubs.push(F.onSnapshot(F.doc(fs, "rates/" + myId), d => { rates = d.exists() ? {[myId]: d.data()} : {}; render(); }, () => {}));
  gsubs.push(F.onSnapshot(sq, {includeMetadataChanges: true}, q => {
    if (!q.metadata.fromCache) shiftsLoaded = true;
    shifts = q.docs.map(d => ({id: d.id, ...d.data()}));
    const was = myShift?.id;
    myShift = shifts.find(s => s.uid === myId && !s.end) || null;
    if (myShift?.id !== was) {
      watchShiftMarks(myShift);
      if (myShift && myShift.markAreas !== true) scheduleShiftWork(0);
    }
    render();
  }, e => toast("Не удалось загрузить смены: " + errMsg(e))));
  if (startedAsManager) {
    watchObjects(null);
    gsubs.push(F.onSnapshot(F.collection(fs, "objectAssignments"), {includeMetadataChanges: true}, q => {
      objectAssignments = Object.fromEntries(q.docs.map(d => [d.id, d.data().objectIds]));
      if (!q.metadata.fromCache) assignmentsLoaded = true;
      render();
    }, e => toast("Не удалось загрузить назначения: " + errMsg(e))));
  } else {
    let lastIds;
    gsubs.push(F.onSnapshot(F.doc(fs, "objectAssignments", myId), {includeMetadataChanges: true}, d => {
      if (d.metadata.fromCache && !d.exists()) return;
      const ids = d.exists() ? d.data().objectIds.filter(id => typeof id === "string" && id && !id.includes("/")) : null;
      const key = JSON.stringify(ids);
      if (key === lastIds) return;
      lastIds = key;
      objectAssignmentIds = ids;
      watchObjects(ids);
    }, e => status("Не удалось загрузить назначения: " + errMsg(e))));
  }
  // пока смена открыта, раз в минуту обновляем время на экране
  setInterval(() => { if (myShift && !$("tab-shift").classList.contains("hidden")) render(); }, 60000);
}

if (String(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey || "").length < 10) {
  view("loadView"); $("loadMessage").textContent = "Сайт ещё не подключён к Firebase: не указаны ключи проекта.";
} else {
  const activeSession = firebaseSessionForSlot(activeAccountSlot);
  auth = activeSession.auth;
  fs = activeSession.fs;
  let userSubs = [];
  A.onAuthStateChanged(auth, u => {
    userSubs.forEach(f => f()); userSubs = [];
    if (!u) {
      const oldAccount = readRememberedAccounts().find(account => account.slot === activeAccountSlot);
      if (oldAccount) updateAccountSession(oldAccount.uid, false);
      myId = null; me = null; view("authView"); setAuthMode("login");
      let switchAccount = null;
      try { switchAccount = JSON.parse(sessionStorage.getItem(accountSwitchKey)); } catch(e) {}
      $("aName").value = switchAccount?.identifier || oldAccount?.identifier || "";
      if (switchAccount?.intent === "login") $("aMsg").textContent = "Для этого аккаунта нет сохранённого сеанса. Введите пароль, чтобы войти.";
      else if (switchAccount?.intent === "add") $("aMsg").textContent = "Войдите в другой аккаунт — его сеанс сохранится на этом устройстве.";
      else if (oldAccount) $("aMsg").textContent = "Сохранённый сеанс завершился. Введите пароль, чтобы войти снова.";
      return;
    }
    if (dataStarted && myId && myId !== u.uid) { location.reload(); return; }
    myId = u.uid; ownerKnown = meKnown = false;
    emailCheckStarted = false;
    renderAccountEmail(u);
    closeCrop(); renderAvatar(null);
    userSubs.push(F.onSnapshot(F.doc(fs, "prefs", u.uid), snap => renderAvatar(snap.data()?.avatar), () => {}));
    loadLookFromAccount();
    view("loadView");
    userSubs.push(F.onSnapshot(F.doc(fs, "config/owner"), d => { ownerUid = d.exists() ? d.data().uid : null; amOwner = ownerUid === myId; ownerKnown = true; gate(); },
      () => { ownerKnown = true; gate(); }));
    userSubs.push(F.onSnapshot(F.doc(fs, "users/" + myId), d => {
      me = d.exists() ? {id: d.id, ...d.data()} : null; meKnown = true;
      $("menuName").textContent = $("profileName").textContent = me?.name || "";
      $("menuInitial").textContent = $("avatarInitial").textContent = (me?.name || "").trim().slice(0,1).toUpperCase();
      rememberAccount(u, isLegacyEmail(u.email) ? me?.name : u.email, me?.name);
      if (dataStarted && !amOwner && me && !me.approved) { location.reload(); return; }
      if (dataStarted && isManager() !== startedAsManager) { location.reload(); return; }   // выдали или забрали «Управление»
      gate();
    }, () => { meKnown = true; gate(); }));
  });
}
