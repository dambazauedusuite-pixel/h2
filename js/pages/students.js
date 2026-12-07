import { initPage, state, $, $$, esc, toast, fillClassSelect, fileToDataURL, softDelete, closeModal } from "../core.js";
import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "../firebase.js";

await initPage("students", "Students");
fillClassSelect($("#filter-class"), { all: true });
["new-std-class", "promote-from", "promote-to"].forEach((id) => fillClassSelect($("#" + id)));

async function load() {
  const body = $("#students-body");
  body.innerHTML = '<tr><td colspan="4"><div class="loader" style="margin:1.5rem auto"></div></td></tr>';
  const cls = $("#filter-class").value;
  const snap = await getDocs(cls === "All" ? collection(db, "students") : query(collection(db, "students"), where("class", "==", cls)));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
  $("#count").textContent = `${rows.length} student${rows.length === 1 ? "" : "s"}`;
  body.innerHTML = rows.length ? rows.map((s) => `
    <tr>
      <td data-label=""><div class="mini-avatar">${s.photo ? `<img src="${s.photo}" alt="">` : esc(s.name[0] || "?")}</div></td>
      <td data-label="Name"><b>${esc(s.name)}</b></td>
      <td data-label="Class"><span class="badge">${esc(s.class)}</span></td>
      <td class="end" data-label=""><a class="icon-btn" href="verify-student.html?id=${s.id}" title="View full record"><i class="fas fa-id-card"></i></a><button class="icon-btn danger" data-del="${s.id}" title="Move to recycle bin"><i class="fas fa-trash"></i></button></td>
    </tr>`).join("") : '<tr><td colspan="4"><div class="empty"><i class="fas fa-user-graduate"></i>No students found</div></td></tr>';
  search();
}
function search() {
  const t = $("#search").value.toLowerCase();
  $$("#students-body tr").forEach((r) => (r.style.display = r.textContent.toLowerCase().includes(t) ? "" : "none"));
}
$("#filter-class").onchange = load;
$("#search").oninput = search;

$("#students-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-del]"); if (!b || !confirm("Move this student to the recycle bin?")) return;
  await softDelete("students", b.dataset.del); toast("Student moved to recycle bin"); load();
});

$("#create-student-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true;
  try {
    const f = $("#new-std-photo").files[0];
    await addDoc(collection(db, "students"), { name: $("#new-std-name").value.trim(), class: $("#new-std-class").value, gender: $("#new-std-gender").value, dob: $("#new-std-dob").value, guardian: $("#new-std-guardian").value.trim(), phone: $("#new-std-phone").value.trim(), address: $("#new-std-address").value.trim(), photo: f ? await fileToDataURL(f) : null, createdAt: new Date() });
    toast("Student added"); closeModal("add-student-modal"); e.target.reset(); load();
  } catch (err) { console.error(err); toast("Could not add student", "error"); }
  btn.disabled = false;
});

/* Promote */
async function loadPromote() {
  const box = $("#promote-list"); box.innerHTML = '<div class="loader"></div>';
  const snap = await getDocs(query(collection(db, "students"), where("class", "==", $("#promote-from").value)));
  box.innerHTML = snap.empty ? '<div class="empty">No students in this class.</div>' : snap.docs.map((d) =>
    `<li><label class="check" style="color:inherit"><input type="checkbox" class="pk" value="${d.id}" checked> ${esc(d.data().name)}</label></li>`).join("");
}
$("#open-promote").addEventListener("click", loadPromote);
$("#promote-from").onchange = loadPromote;
$("#pick-all").onclick = () => $$(".pk").forEach((c) => (c.checked = true));
$("#pick-none").onclick = () => $$(".pk").forEach((c) => (c.checked = false));
$("#do-promote").onclick = async () => {
  const to = $("#promote-to").value, ids = $$(".pk:checked").map((c) => c.value);
  if (!ids.length) return toast("No students selected", "error");
  if (!confirm(`Promote ${ids.length} student(s) to ${to}?`)) return;
  try { await Promise.all(ids.map((id) => updateDoc(doc(db, "students", id), { class: to }))); toast("Students promoted"); closeModal("promote-modal"); load(); }
  catch (err) { console.error(err); toast("Promotion failed", "error"); }
};
load();
