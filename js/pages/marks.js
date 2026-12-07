import { initPage, $, $$, esc, toast, fillClassSelect, fillSessionTerm, calcGrade } from "../core.js";
import { db, collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where } from "../firebase.js";

await initPage("marks", "Manage Marks");
fillClassSelect($("#marks-class"));
fillSessionTerm($("#marks-session"), $("#marks-term"));

const sel = () => ({ cls: $("#marks-class").value, sub: $("#marks-subject").value, session: $("#marks-session").value, term: $("#marks-term").value });

async function loadSubjects() {
  const sub = $("#marks-subject"); sub.innerHTML = "<option>Loading…</option>";
  const snap = await getDocs(query(collection(db, "subjects"), where("className", "==", $("#marks-class").value)));
  const names = [...new Set(snap.docs.map((d) => d.data().name))].sort();
  sub.innerHTML = names.length ? names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") : '<option value="">No subjects for this class</option>';
  $("#sheet").classList.add("hide");
}
$("#marks-class").onchange = loadSubjects;

const marksQuery = ({ cls, sub, session, term }) => query(collection(db, "marks"), where("class", "==", cls), where("subject", "==", sub), where("session", "==", session), where("term", "==", term));

async function loadSheet() {
  const s = sel(); if (!s.sub) return toast("Select a subject first", "error");
  const body = $("#marks-body"); $("#sheet").classList.remove("hide");
  body.innerHTML = '<tr><td colspan="5"><div class="loader" style="margin:1.5rem auto"></div></td></tr>';
  const [stds, marks] = await Promise.all([getDocs(query(collection(db, "students"), where("class", "==", s.cls))), getDocs(marksQuery(s))]);
  const map = {}; marks.forEach((d) => (map[d.data().studentId] = { ...d.data(), docId: d.id }));
  const list = stds.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
  $("#sheet-title").textContent = `${s.sub} · ${s.cls}`;
  body.innerHTML = list.length ? list.map((st, i) => {
    const m = map[st.id] || {}, ca = Number(m.ca ?? ((m.ca1 || 0) + (m.ca2 || 0))) || 0, ex = Number(m.exam) || 0;
    return `<tr data-sid="${st.id}" data-docid="${m.docId || ""}">
      <td data-label="#">${i + 1}</td><td data-label="Student"><b>${esc(st.name)}</b></td>
      <td data-label="CA (40)"><input class="input mk" type="number" inputmode="decimal" min="0" max="40" name="ca" value="${ca}"></td>
      <td data-label="Exam (60)"><input class="input mk" type="number" inputmode="decimal" min="0" max="60" name="exam" value="${ex}"></td>
      <td data-label="Total / Grade" class="num"><b class="tot">${ca + ex}</b> <span class="badge gr">${calcGrade(ca + ex)}</span></td></tr>`;
  }).join("") : '<tr><td colspan="5"><div class="empty"><i class="fas fa-user-graduate"></i>No students in this class</div></td></tr>';
}

$("#marks-body").addEventListener("input", (e) => {
  const inp = e.target.closest(".mk"); if (!inp) return;
  const max = Number(inp.max); if (Number(inp.value) > max) inp.value = max; if (Number(inp.value) < 0) inp.value = 0;
  const r = inp.closest("tr"), t = (Number(r.querySelector("[name=ca]").value) || 0) + (Number(r.querySelector("[name=exam]").value) || 0);
  r.querySelector(".tot").textContent = t; r.querySelector(".gr").textContent = calcGrade(t);
});

$("#load-sheet").onclick = loadSheet;
$("#save-marks").onclick = async () => {
  const s = sel(), btn = $("#save-marks"); btn.disabled = true;
  try {
    await Promise.all($$("#marks-body tr[data-sid]").map((r) => {
      const ca = Number(r.querySelector("[name=ca]").value) || 0, exam = Number(r.querySelector("[name=exam]").value) || 0;
      const data = { studentId: r.dataset.sid, class: s.cls, subject: s.sub, ca, exam, total: ca + exam, session: s.session, term: s.term };
      return r.dataset.docid ? updateDoc(doc(db, "marks", r.dataset.docid), data) : addDoc(collection(db, "marks"), data);
    }));
    toast("Marks saved"); loadSheet();
  } catch (err) { console.error(err); toast("Error saving marks", "error"); }
  btn.disabled = false;
};
$("#clear-marks").onclick = async () => {
  const s = sel();
  if (!confirm(`Delete ALL marks for ${s.sub} in ${s.cls} (${s.session} ${s.term})?`)) return;
  const snap = await getDocs(marksQuery(s));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  toast("Marks cleared"); loadSheet();
};
loadSubjects();
