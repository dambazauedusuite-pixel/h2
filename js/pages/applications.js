import { initPage, state, $, $$, esc, toast, qrDataURL, printHTML, vid, randomId, registerVerification, optionsHTML } from "../core.js";
import { db, collection, getDocs, addDoc, doc, getDoc, updateDoc, deleteDoc } from "../firebase.js";
import { ackSlipHTML, admissionLetterHTML, recordSheetHTML } from "../templates.js";
import { APPLY_URL, APPLY_LINK } from "../config.js";

const admin = await initPage("applications", "Applications");
const cfgSnap = await getDoc(doc(db, "application_config", "main")); const cfg = cfgSnap.exists() ? cfgSnap.data() : { letter: {} };
let all = [], tab = "all", cur = null, pick = "pending";
const LBL = { pending: ["Pending", "fa-hourglass-half"], admitted: ["Admitted", "fa-circle-check"], not_admitted: ["Not admitted", "fa-circle-xmark"] };
$("#ap-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);
const dt = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");

async function load() { all = (await getDocs(collection(db, "applications"))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || "")); render(); }
function render() {
  const n = (s) => all.filter((a) => s === "all" || (a.status || "pending") === s).length;
  $("#ap-stats").innerHTML = [["Total applicants", all.length, "fa-clipboard-list", ""], ["Pending", n("pending"), "fa-hourglass-half", "red"], ["Admitted", n("admitted"), "fa-circle-check", ""], ["Not admitted", n("not_admitted"), "fa-circle-xmark", "red"], ["Enrolled", all.filter((a) => a.enrolled).length, "fa-user-graduate", ""]].map(([l, v, i, c]) => `<div class="stat ${c}"><div class="ic"><i class="fas ${i}"></i></div><small>${l}</small><strong>${v}</strong></div>`).join("");
  $("#ap-tabs").innerHTML = [["all", "All"], ["pending", "Pending"], ["admitted", "Admitted"], ["not_admitted", "Not admitted"]].map(([k, l]) => `<button class="pill${tab === k ? " on" : ""}" data-tab="${k}">${l}<b>${n(k)}</b></button>`).join("");
  const q = $("#ap-search").value.toLowerCase(), cl = $("#ap-class").value;
  const rows = all.filter((a) => (tab === "all" || (a.status || "pending") === tab) && (cl === "All" || a.className === cl) && `${a.studentName} ${a.appNo}`.toLowerCase().includes(q));
  $("#ap-list").innerHTML = rows.length ? rows.map((a) => { const s = a.status || "pending"; return `<div class="apr" data-open="${a.id}"><div class="mini-avatar">${a.photo ? `<img src="${a.photo}" alt="">` : esc((a.studentName || "?")[0])}</div><div><b>${esc(a.studentName)}</b><small>${esc(a.className)} · <span class="no">${esc(a.appNo)}</span></small></div><div><span class="sb ${s}"><i class="fas ${LBL[s][1]}"></i> ${LBL[s][0]}</span>${a.enrolled ? ' <span class="badge ok">Enrolled</span>' : ""}${a.adminComment ? ' <i class="fas fa-comment" style="color:var(--blue)" title="Has comment"></i>' : ""}</div><small>${dt(a.submittedAt)}</small></div>`; }).join("")
    : `<div class="empty"><i class="fas fa-clipboard-list"></i><b>No applications here yet</b><span>${all.length ? "Try another filter." : `Share your link: <b>${esc(APPLY_LINK)}</b>`}</span></div>`;
}
$("#ap-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; render(); } });
$("#ap-search").oninput = render; $("#ap-class").onchange = render;
$("#ap-list").addEventListener("click", (e) => { const r = e.target.closest("[data-open]"); if (r) openApp(r.dataset.open); });

/* ---------- Detail ---------- */
function openApp(id) {
  cur = all.find((a) => a.id === id); if (!cur) return; pick = cur.status || "pending";
  const groups = {}; (cur.entries || []).forEach((e) => (groups[e.step] ||= []).push(e));
  const fv = (e) => (e.type === "date" && e.value ? new Date(e.value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : e.value);
  $("#ap-body").innerHTML = `<div class="apm"><div>
      <div class="apm-id">${cur.photo ? `<img src="${cur.photo}" alt="">` : `<span class="ph">${esc((cur.studentName || "?")[0])}</span>`}<div><h3>${esc(cur.studentName)}</h3><p>Applying for <b>${esc(cur.className)}</b></p><span class="no">${esc(cur.appNo)}</span><p class="hint">Submitted ${dt(cur.submittedAt)}${cur.admission ? ` · Admission No. <b>${esc(cur.admission.admissionNo)}</b>` : ""}</p></div></div>
      ${Object.entries(groups).map(([s, items]) => `<div class="apm-grp"><h4>${esc(s)}</h4>${items.map((e) => `<div><dt>${esc(e.label)}</dt><dd>${esc(fv(e))}</dd></div>`).join("")}</div>`).join("")}</div>
    <div class="apm-act"><div class="card" style="padding:1rem"><span class="label">Decision</span><div class="seg" style="margin:.5rem 0 .8rem">${Object.entries(LBL).map(([k, [l, i]]) => `<button class="${k}${pick === k ? " on" : ""}" data-pick="${k}"><i class="fas ${i}"></i>${l}</button>`).join("")}</div>
      <div class="field"><label>Comment for the applicant (optional)</label><textarea class="textarea input" id="ap-comment" rows="3" placeholder="Shown on the applicant's status page">${esc(cur.adminComment || "")}</textarea></div>
      <button class="btn btn-primary btn-block" id="ap-save" style="margin-top:.8rem"><i class="fas fa-floppy-disk"></i> Save decision</button></div>
      <div class="acts"><button class="btn btn-ghost" id="a-slip"><i class="fas fa-print"></i> Print acknowledgement slip</button>
        ${(cur.status === "admitted" && cur.admission) ? '<button class="btn btn-ghost" id="a-letter"><i class="fas fa-file-signature"></i> Print admission letter</button>' : ""}
        <button class="btn btn-ghost" id="a-sheet"><i class="fas fa-table-list"></i> Print record sheet (A4 landscape)</button>
        ${cur.status === "admitted" ? (cur.enrolled ? `<div class="enr"><i class="fas fa-circle-check"></i><span>Enrolled as a student · <a href="verify-student.html?id=${esc(cur.studentId)}"><b>View record</b></a></span></div>` : '<button class="btn btn-accent" id="a-enrol"><i class="fas fa-user-plus"></i> Move to students (enrol)</button>') : ""}
        <button class="btn btn-danger-soft" id="a-del"><i class="fas fa-trash"></i> Delete application</button></div></div></div>`;
  $("#ap-modal").classList.add("active");
}
$("#ap-body").addEventListener("click", (e) => {
  const p = e.target.closest("[data-pick]"); if (p) { pick = p.dataset.pick; $$("[data-pick]").forEach((b) => b.classList.toggle("on", b === p)); return; }
  const id = e.target.closest("button")?.id; if (!id) return;
  ({ "ap-save": save, "a-slip": slip, "a-letter": letter, "a-sheet": sheet, "a-enrol": enrol, "a-del": del })[id]?.();
});

const refOf = () => doc(db, "applications", cur.id);
async function save() {
  const btn = $("#ap-save"); btn.disabled = true;
  try {
    const patch = { status: pick, adminComment: $("#ap-comment").value.trim(), reviewedAt: new Date().toISOString(), reviewedBy: admin.email };
    if (pick === "admitted" && !cur.admission) patch.admission = await buildAdmission();
    await updateDoc(refOf(), patch); Object.assign(cur, patch); toast(pick === "admitted" ? "Applicant admitted. The admission letter is ready." : "Decision saved");
    render(); openApp(cur.id);
  } catch (e) { console.error(e); toast("Could not save the decision", "error"); btn.disabled = false; }
}
async function buildAdmission() {
  const yr = new Date().getFullYear(), seq = Math.max(0, ...all.map((a) => parseInt((a.admission?.admissionNo || "").split("/").pop()) || 0)) + 1;
  const L = cfg.letter || {}, session = L.session || state.activeSession || "", no = `DA/${yr}/${String(seq).padStart(3, "0")}`;
  const verifyUrl = await registerVerification(vid("AD", cur.appNo), { type: "Admission Letter", studentName: cur.studentName, class: cur.className, session });
  return { admissionNo: no, session, resumption: L.resumption || "", requirements: L.requirements || [], feeNote: L.feeNote || "", notes: L.notes || "", principalName: state.school.principal || "", signature: state.school.signature || "", admittedAt: new Date().toISOString(), verifyUrl };
}
async function slip() { printHTML(ackSlipHTML(cur, { qr: await qrDataURL(`${APPLY_URL}?no=${encodeURIComponent(cur.appNo)}`, 150), link: APPLY_LINK, requirements: cfg.letter?.requirements || [] })); }
async function letter() { printHTML(admissionLetterHTML(cur, { qr: await qrDataURL(cur.admission.verifyUrl, 150) })); }
async function sheet() {
  if (cur.enrolled) return (location.href = `verify-student.html?id=${cur.studentId}&sheet=1`);
  const g = (k) => cur.entries?.find((e) => e.key === k)?.value || "", code = randomId("RS");
  const url = await registerVerification(code, { type: "Student Record Sheet", studentName: cur.studentName, class: cur.className });
  const rec = { student: { name: cur.studentName, class: cur.className, photo: cur.photo, dob: g("dob"), gender: g("gender"), guardian: g("guardianName"), phone: g("guardianPhone"), address: g("address"), idCode: cur.appNo, enrolled: "" }, terms: [], payments: [], totalPaid: 0, overall: { average: 0 } };
  printHTML(recordSheetHTML(rec, { code, qr: await qrDataURL(url, 140), admissionNo: cur.admission?.admissionNo || "", extra: (cur.entries || []).filter((e) => !["gender", "dob", "guardianName", "guardianPhone", "address"].includes(e.key)) }), { landscape: true });
}
async function enrol() {
  if (!confirm(`Move ${cur.studentName} to the students list in ${cur.className}?`)) return;
  const g = (k) => cur.entries?.find((e) => e.key === k)?.value || "";
  try {
    const s = await addDoc(collection(db, "students"), { name: cur.studentName, class: cur.className, gender: g("gender"), dob: g("dob"), guardian: g("guardianName"), phone: g("guardianPhone"), address: g("address"), photo: cur.photo || null, createdAt: new Date(), applicationNo: cur.appNo, admissionNo: cur.admission?.admissionNo || "" });
    const patch = { enrolled: true, studentId: s.id, enrolledAt: new Date().toISOString() }; await updateDoc(refOf(), patch); Object.assign(cur, patch);
    toast("Enrolled as a student"); render(); openApp(cur.id);
  } catch (e) { console.error(e); toast("Could not enrol the student", "error"); }
}
async function del() { if (!confirm("Delete this application permanently?")) return; await deleteDoc(refOf()); toast("Application deleted"); $("#ap-modal").classList.remove("active"); load(); }
load();
