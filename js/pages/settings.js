import { initPage, state, $, esc, toast, fillSessionTerm, saveActive, softDelete, loadClasses, loadSessions, signatureToPNG } from "../core.js";
import { auth, db, collection, getDocs, addDoc, doc, getDoc, setDoc, updateDoc, query, where, sendPasswordResetEmail } from "../firebase.js";
import { DEFAULT_TERMS } from "../config.js";

await initPage("settings", "Settings");

/* Active session & term */
fillSessionTerm($("#global-session"), $("#global-term"));
$("#save-active").onclick = async () => {
  const s = $("#global-session").value, t = $("#global-term").value; if (!s || !t) return toast("Select a session and term", "error");
  await saveActive(s, t); toast("Active session and term saved");
};

/* School profile (public details) + principal (name & signature are private to signed-in staff) */
const FIELDS = ["name", "arabic", "motto", "address", "phone", "email"];
FIELDS.forEach((f) => { $("#sc-" + f).value = state.school[f] || ""; });
$("#sc-principal").value = state.school.principal || "";
let sig = state.school.signature || "";
const showSig = () => { $("#sig-prev").innerHTML = sig ? `<img src="${sig}" alt="Signature">` : "<span>No signature uploaded yet</span>"; };
showSig();
$("#sig-file").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { sig = await signatureToPNG(f, { removeBg: $("#sig-clean").checked }); showSig(); toast("Signature ready. Press Save profile to keep it."); }
  catch (err) { console.error(err); toast("Could not read that image", "error"); }
});
$("#sig-remove").onclick = () => { sig = ""; $("#sig-file").value = ""; showSig(); };
$("#school-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map((f) => [f, $("#sc-" + f).value.trim()])), name = $("#sc-principal").value.trim();
  try {
    await setDoc(doc(db, "settings", "school"), data, { merge: true });
    await setDoc(doc(db, "settings", "principal"), { name, signature: sig });
    Object.assign(state.school, data, { principal: name, signature: sig }); toast("School profile saved");
  } catch (err) { console.error(err); toast("Could not save profile", "error"); }
});

/* Classes */
function renderClasses() {
  $("#class-list").innerHTML = state.classes.map((c) => `<li><span>${esc(c)}</span><button class="icon-btn danger" data-del-class="${esc(c)}" title="Move to recycle bin"><i class="fas fa-trash"></i></button></li>`).join("");
}
$("#add-class-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#new-class").value.trim(); if (!name) return;
  if (state.classes.includes(name)) return toast("That class already exists", "error");
  await addDoc(collection(db, "classes"), { name, order: Date.now() });
  $("#new-class").value = ""; await loadClasses(); renderClasses(); toast("Class added");
});
$("#class-list").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-del-class]"); if (!b || !confirm(`Move class "${b.dataset.delClass}" to the recycle bin?`)) return;
  const snap = await getDocs(query(collection(db, "classes"), where("name", "==", b.dataset.delClass)));
  await Promise.all(snap.docs.map((d) => softDelete("classes", d.id)));
  await loadClasses(); renderClasses(); toast("Class moved to recycle bin");
});

/* Sessions & terms */
function renderSessions() {
  $("#sessions-list").innerHTML = state.sessions.map((s) => `
    <div class="sess"><div class="sess-head"><b>${esc(s.name)}</b>${s.name === state.activeSession ? '<span class="badge ok">Active</span>' : ""}<button class="icon-btn danger" data-del-sess="${s.id}" title="Move to recycle bin"><i class="fas fa-trash"></i></button></div>
    <div class="chips">${(s.terms || DEFAULT_TERMS).map((t) => `<span class="chip" style="padding-right:.75rem">${esc(t)}</span>`).join("")}</div>
    <form class="inline-add" data-sess="${s.id}"><input class="input" placeholder="Add a term…" required><button class="btn btn-soft btn-sm" type="submit">Add term</button></form></div>`).join("");
}
$("#add-session-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#new-session").value.trim(); if (!name) return;
  await addDoc(collection(db, "sessions"), { name, terms: DEFAULT_TERMS });
  $("#new-session").value = ""; await loadSessions(); renderSessions(); fillSessionTerm($("#global-session"), $("#global-term")); toast("Session added");
});
$("#sessions-list").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target.closest("[data-sess]"), term = form.querySelector("input").value.trim(); if (!term) return;
  const ref = doc(db, "sessions", form.dataset.sess), terms = (await getDoc(ref)).data().terms || [];
  if (terms.includes(term)) return toast("Term already exists", "error");
  await updateDoc(ref, { terms: [...terms, term] }); await loadSessions(); renderSessions(); toast("Term added");
});
$("#sessions-list").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-del-sess]"); if (!b || !confirm("Move this session to the recycle bin? Marks and receipts stay saved.")) return;
  await softDelete("sessions", b.dataset.delSess); await loadSessions(); renderSessions(); toast("Session moved to recycle bin");
});

/* Account */
$("#acct-email").textContent = state.user.email;
$("#reset-pw").onclick = async () => {
  try { await sendPasswordResetEmail(auth, state.user.email); toast("Reset link sent to " + state.user.email); }
  catch (err) { console.error(err); toast("Could not send reset email", "error"); }
};
renderClasses(); renderSessions();
