const AUTH_KEY="teacher_attendance_logged_in";
const TEACHER_USERNAME="Harsha";
const TEACHER_PASSWORD="Harsha@31";
const DB_KEY="student_attendance_subject_v2";
let db=loadDatabase(),currentQR=null,scanner=null,activeSession=null;

function defaultDatabase(){return{students:[],subjects:[],sessions:[],attendance:[]}}
function loadDatabase(){
  try{const old=localStorage.getItem(DB_KEY);if(old){const data=JSON.parse(old);data.students??=[];data.subjects??=[];data.sessions??=[];data.attendance??=[];return data}}catch(e){console.error(e)}
  return defaultDatabase()
}
function save(){localStorage.setItem(DB_KEY,JSON.stringify(db))}
function makeId(prefix="ID"){return prefix+"-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,8).toUpperCase()}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function today(){return new Date().toISOString().slice(0,10)}
function nowTime(){return new Date().toLocaleTimeString()}
function msg(text,className=""){const el=document.getElementById("msg");el.textContent=text;el.className=className}
function subjectMsg(text,className=""){const el=document.getElementById("subjectMsg");el.textContent=text;el.className=className}

function togglePasswordVisibility(){
  const input=document.getElementById("teacherPassword"),button=document.querySelector(".passwordToggle");
  const showing=input.type==="password";input.type=showing?"text":"password";
  button.setAttribute("aria-label",showing?"Hide password":"Show password");
  button.title=showing?"Hide password":"Show password";
  document.getElementById("passwordEye").textContent=showing?"🙈":"👁";
}

function teacherLogin(event){
  event.preventDefault();
  const u=document.getElementById("teacherUsername").value.trim(),p=document.getElementById("teacherPassword").value;
  if(u===TEACHER_USERNAME&&p===TEACHER_PASSWORD){
    sessionStorage.setItem(AUTH_KEY,"1");document.getElementById("loginPage").classList.add("hidden");document.getElementById("appShell").classList.remove("hidden");document.getElementById("loginMsg").textContent="";initialiseApplication()
  }else{document.getElementById("loginMsg").textContent="Invalid username or password.";document.getElementById("loginMsg").className="error"}
}
function teacherLogout(){stopScanner();sessionStorage.removeItem(AUTH_KEY);document.getElementById("appShell").classList.add("hidden");document.getElementById("loginPage").classList.remove("hidden");document.getElementById("teacherPassword").value=""}
function isTeacherLoggedIn(){return sessionStorage.getItem(AUTH_KEY)==="1"}

function show(pageId){
  document.querySelectorAll(".page").forEach(x=>x.classList.add("hidden"));
  document.getElementById(pageId).classList.remove("hidden");
  if(pageId==="students")renderStudents();
  if(pageId==="subjects")renderSubjects();
  if(pageId==="scan"){renderSubjectSelects();renderToday()}
  if(pageId==="reports"){renderSubjectSelects();renderStudentReportSelect();renderReport()}
  if(pageId!=="scan")stopScanner()
}
function initialiseApplication(){renderStudents();renderSubjects();renderSubjectSelects();renderStudentReportSelect();setDefaultDates();renderReport()}

function addStudent(){
  const roll=document.getElementById("roll").value.trim(),name=document.getElementById("name").value.trim(),className=document.getElementById("className").value.trim(),division=document.getElementById("division").value.trim(),email=document.getElementById("email").value.trim();
  if(!roll||!name)return msg("Roll No and Name are required.","error");
  if(db.students.some(s=>String(s.rollNo).toLowerCase()===roll.toLowerCase()))return msg("Roll No already exists.","error");
  db.students.push({id:makeId("STU"),rollNo:roll,name,className,division,email,qrId:"STU-"+crypto.randomUUID()});save();
  ["roll","name","className","division","email"].forEach(x=>document.getElementById(x).value="");msg("Student added successfully.","ok");renderStudents();renderStudentReportSelect()
}
function renderStudents(){
  const search=(document.getElementById("search")?.value||"").toLowerCase();
  const students=db.students.filter(s=>[s.rollNo,s.name,s.className,s.division,s.email].join(" ").toLowerCase().includes(search));
  document.getElementById("count").textContent=`${db.students.length} students`;
  document.getElementById("studentList").innerHTML=students.map(s=>`
    <div class="student"><div><b>${esc(s.rollNo)} - ${esc(s.name)}</b>
    <small>Class ${esc(s.className)} ${esc(s.division)} • ${esc(s.email||"No email")}</small>
    <small>Student QR ID: ${esc(s.qrId)}</small></div>
    <div class="actions"><button onclick="showQR('${s.id}')">QR</button><button onclick="sendEmail('${s.id}')">Email QR</button><button class="danger" onclick="deleteStudent('${s.id}')">Delete</button></div></div>`).join("")||"<p>No students found.</p>"
}
function deleteStudent(studentId){
  const student=db.students.find(s=>s.id===studentId);if(!student)return;
  if(!confirm(`Delete ${student.name}?\n\nAll attendance records for this student will also be deleted.`))return;
  db.students=db.students.filter(s=>s.id!==studentId);db.attendance=db.attendance.filter(a=>a.studentId!==studentId);save();renderStudents();renderStudentReportSelect()
}


async function exportClasswiseQRPDF(){
  if(!db.students.length)return alert("No students available to export.");
  if(typeof QRCode==="undefined"||!window.jspdf?.jsPDF)return alert("QR or PDF library is not available. Please connect to the internet once and reload the app.");
  const students=[...db.students].sort((a,b)=>
    String(a.className||"").localeCompare(String(b.className||""),undefined,{numeric:true,sensitivity:"base"})||
    String(a.division||"").localeCompare(String(b.division||""),undefined,{numeric:true,sensitivity:"base"})||
    String(a.rollNo||"").localeCompare(String(b.rollNo||""),undefined,{numeric:true,sensitivity:"base"})||
    String(a.name||"").localeCompare(String(b.name||""))
  );
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({orientation:"portrait",unit:"mm",format:"a4"});
  const pageW=210,pageH=297,marginX=9,top=23,cols=4,rows=6,perPage=24;
  const cellW=(pageW-2*marginX)/cols,cellH=44;
  const qrSize=31;
  const temp=document.createElement("div");
  temp.style.cssText="position:fixed;left:-10000px;top:0;width:120px;height:120px;";
  document.body.appendChild(temp);
  try{
    for(let i=0;i<students.length;i++){
      if(i>0&&i%perPage===0)doc.addPage();
      const st=students[i],slot=i%perPage,row=Math.floor(slot/cols),col=slot%cols;
      if(slot===0){
        const classLabel=st.className?`Class ${st.className}${st.division?" - "+st.division:""}`:"Class not specified";
        doc.setFont("helvetica","bold");doc.setFontSize(14);
        doc.text("Student QR Codes",pageW/2,11,{align:"center"});
        doc.setFont("helvetica","normal");doc.setFontSize(9);
        doc.text(`Class-wise order • ${students.length} students • ${Math.floor((students.length-1)/perPage)+1} page(s)`,pageW/2,17,{align:"center"});
      }
      temp.innerHTML="";
      new QRCode(temp,{text:String(st.qrId||""),width:240,height:240,correctLevel:QRCode.CorrectLevel.M});
      const canvas=temp.querySelector("canvas");
      const img=temp.querySelector("img");
      const data=canvas?canvas.toDataURL("image/png"):img?.src;
      if(!data)throw new Error(`Could not create QR for ${st.name||st.rollNo}.`);
      const x=marginX+col*cellW+(cellW-qrSize)/2;
      const y=top+row*cellH;
      doc.addImage(data,"PNG",x,y,qrSize,qrSize);
      doc.setFont("helvetica","bold");doc.setFontSize(8);
      const label=`${st.rollNo||""} - ${st.name||""}`.trim().replace(/^-\s*/,"");
      const lines=doc.splitTextToSize(label,cellW-3).slice(0,2);
      doc.text(lines,x+qrSize/2,y+qrSize+4,{align:"center"});
      doc.setFont("helvetica","normal");doc.setFontSize(7);
      const classLine=`${st.className||"Class N/A"}${st.division?" • "+st.division:""}`;
      doc.text(doc.splitTextToSize(classLine,cellW-3).slice(0,1),x+qrSize/2,y+qrSize+11,{align:"center"});
    }
    const date=new Date().toISOString().slice(0,10);
    doc.save(`Classwise_Student_QR_Codes_${date}.pdf`);
  }catch(err){
    console.error(err);alert("Could not generate the QR PDF: "+(err.message||err));
  }finally{temp.remove();}
}

function showQR(studentId){
  currentQR=db.students.find(s=>s.id===studentId);if(!currentQR)return;
  document.getElementById("qrTitle").textContent=`${currentQR.rollNo} - ${currentQR.name}`;
  document.getElementById("qrText").textContent=currentQR.qrId;
  const c=document.getElementById("qr");c.innerHTML="";new QRCode(c,{text:currentQR.qrId,width:240,height:240});
  document.getElementById("qrModal").classList.remove("hidden")
}
function closeQR(){document.getElementById("qrModal").classList.add("hidden")}
function qrCanvas(containerId){return document.querySelector(`#${containerId} canvas`)||document.querySelector(`#${containerId} img`)}
function elementToDataURL(el){if(!el)return null;if(el.tagName==="CANVAS")return el.toDataURL("image/png");return el.src}
function downloadDataURL(dataURL,filename){const a=document.createElement("a");a.href=dataURL;a.download=filename;document.body.appendChild(a);a.click();a.remove()}
function downloadQR(){if(!currentQR)return;const data=elementToDataURL(qrCanvas("qr"));if(data)downloadDataURL(data,`${currentQR.rollNo}_${currentQR.name}_QR.png`)}
function emailQR(){if(currentQR)sendEmail(currentQR.id)}
function sendEmail(studentId){
  const student=db.students.find(s=>s.id===studentId);if(!student)return;
  if(!student.email)return alert("No email address saved for this student.");
  showQR(student.id);
  setTimeout(()=>{
    const data=elementToDataURL(qrCanvas("qr"));if(data)downloadDataURL(data,`${student.rollNo}_${student.name}_QR.png`);
    const subject=encodeURIComponent("Student Attendance QR Code");
    const body=encodeURIComponent(`Hello ${student.name},\n\nYour Student Attendance QR code has been downloaded. Please attach the PNG file to this email before sending.\n\nRoll No: ${student.rollNo}\nQR ID: ${student.qrId}\n\nStudent Attendance System`);
    window.location.href=`mailto:${encodeURIComponent(student.email)}?subject=${subject}&body=${body}`
  },250)
}

function addSubject(){
  const code=document.getElementById("subjectCode").value.trim(),name=document.getElementById("subjectName").value.trim();
  if(!name)return subjectMsg("Subject name is required.","error");
  if(db.subjects.some(s=>s.name.toLowerCase()===name.toLowerCase()))return subjectMsg("Subject already exists.","error");
  db.subjects.push({id:makeId("SUB"),code,name,studentIds:[]});save();document.getElementById("subjectCode").value="";document.getElementById("subjectName").value="";subjectMsg("Subject added successfully.","ok");renderSubjects();renderSubjectSelects()
}
function renderSubjects(){
  const c=document.getElementById("subjectList");if(!c)return;
  if(!db.subjects.length){c.innerHTML="<p>No subjects added.</p>";return}
  c.innerHTML=db.subjects.map(s=>{
    const assigned=Array.isArray(s.studentIds)?s.studentIds.length:db.students.length;
    return `<div class="student"><div><b>${esc(s.code||"")}${s.code?" - ":""}${esc(s.name)}</b><small>${assigned} assigned students</small><small>Subject ID: ${esc(s.id)}</small></div><button class="danger" onclick="deleteSubject('${s.id}')">Delete</button></div>`
  }).join("")
  const sel=document.getElementById("assignSubject");if(sel){const cur=sel.value;sel.innerHTML=subjectOptions();if(db.subjects.some(s=>s.id===cur))sel.value=cur}
}
function assignmentMessage(text,kind="ok"){const el=document.getElementById("assignmentMsg");if(el){el.textContent=text;el.className=kind}}
function getSubjectRoster(subject){
  // Subjects created before enrollment support retain their previous all-students behavior.
  return Array.isArray(subject.studentIds)?db.students.filter(st=>subject.studentIds.includes(st.id)):db.students.slice()
}
function assignStudentsByRoll(){
  const subject=db.subjects.find(s=>s.id===document.getElementById("assignSubject").value);
  if(!subject)return assignmentMessage("Please select a subject.","error");
  const rolls=document.getElementById("assignRollNumbers").value.split(/[\\s,;]+/).map(x=>x.trim()).filter(Boolean);
  if(!rolls.length)return assignmentMessage("Enter at least one roll number.","error");
  subject.studentIds=Array.isArray(subject.studentIds)?subject.studentIds:[];
  let added=0,missing=[];
  rolls.forEach(roll=>{
    const st=db.students.find(x=>String(x.rollNo).toLowerCase()===roll.toLowerCase());
    if(!st){missing.push(roll);return}
    if(!subject.studentIds.includes(st.id)){subject.studentIds.push(st.id);added++}
  });
  save();renderSubjects();
  assignmentMessage(`${added} student(s) assigned.${missing.length?" Not found: "+missing.join(", "):""}`,missing.length?"error":"ok");
}
function parseAssignmentCSVLine(line){return parseCSVLine(line).map(v=>v.replace(/^["']|["']$/g,"").trim())}
function importSubjectAssignments(event){
  const file=event.target.files?.[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=()=>{
    const lines=String(reader.result||"").split(/\\r?\\n/).filter(x=>x.trim());
    if(lines.length<2)return assignmentMessage("CSV has no assignment rows.","error");
    const headers=parseAssignmentCSVLine(lines.shift()).map(x=>x.toLowerCase());
    const col=(...names)=>names.map(n=>headers.indexOf(n)).find(i=>i>=0);
    const ri=col("rollno","roll"),si=col("subjectcode","subject_code","subjectname","subject");
    if(ri===undefined||si===undefined)return assignmentMessage("CSV must contain rollNo and subjectCode (or subjectName) columns.","error");
    let added=0,skipped=0;
    lines.forEach(line=>{
      const vals=parseAssignmentCSVLine(line),roll=vals[ri]||"",subjectValue=vals[si]||"";
      const student=db.students.find(st=>String(st.rollNo).toLowerCase()===roll.toLowerCase());
      const subject=db.subjects.find(s=>String(s.code||"").toLowerCase()===subjectValue.toLowerCase()||s.name.toLowerCase()===subjectValue.toLowerCase());
      if(!student||!subject){skipped++;return}
      subject.studentIds=Array.isArray(subject.studentIds)?subject.studentIds:[];
      if(!subject.studentIds.includes(student.id)){subject.studentIds.push(student.id);added++}
    });
    save();renderSubjects();assignmentMessage(`${added} assignment(s) imported.${skipped?" "+skipped+" row(s) skipped (student or subject not found).":""}`,skipped?"error":"ok");
    event.target.value="";
  };
  reader.readAsText(file);
}
function deleteSubject(subjectId){
  const subject=db.subjects.find(s=>s.id===subjectId);if(!subject)return;
  if(db.sessions.some(s=>s.subjectId===subjectId))return alert("This subject already has attendance sessions. Keep it for reporting, or delete its data from a backup/edit workflow.");
  if(!confirm(`Delete subject "${subject.name}"?`))return;
  db.subjects=db.subjects.filter(s=>s.id!==subjectId);save();renderSubjects();renderSubjectSelects()
}
function subjectOptions(includeAll=false){return(includeAll?`<option value="">All Subjects</option>`:`<option value="">Select Subject</option>`)+db.subjects.map(s=>`<option value="${esc(s.id)}">${esc(s.code||"")}${s.code?" - ":""}${esc(s.name)}</option>`).join("")}
function renderSubjectSelects(){
  ["attendanceSubject","reportSubject"].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;const cur=el.value;el.innerHTML=subjectOptions(id==="reportSubject");if(db.subjects.some(s=>s.id===cur))el.value=cur
  })
}

function createAttendanceSession(){
  const subjectId=document.getElementById("attendanceSubject").value;
  const title=document.getElementById("sessionTitle").value.trim();
  if(!subjectId)return alert("Please select a subject first.");
  const subject=db.subjects.find(s=>s.id===subjectId);if(!subject)return;
  const session={id:makeId("SES"),subjectId,title,date:today(),startTime:nowTime(),endTime:null,studentIds:getSubjectRoster(subject).map(st=>st.id)};
  db.sessions.push(session);save();activeSession=session;
  document.getElementById("activeSessionBox").classList.remove("hidden");
  document.getElementById("activeSessionSubject").textContent=`${subject.code?subject.code+" - ":""}${subject.name}`;
  document.getElementById("activeSessionDetails").textContent=`${session.date} • Started ${session.startTime}`;
  document.getElementById("sessionQR").innerHTML="<p class='ok'>Subject selected. Scan each student's personal QR code below.</p>";
  document.getElementById("scanMsg").textContent=`Attendance ready for ${subject.name}. Students use their single personal QR.`;
}
function closeAttendanceSession(){
  if(!activeSession)return;
  const session=activeSession,subject=db.subjects.find(s=>s.id===session.subjectId);
  const roster=(session.studentIds||getSubjectRoster(subject||{studentIds:[]} ).map(st=>st.id));
  let absent=0;
  roster.forEach(studentId=>{
    const existing=db.attendance.find(a=>a.sessionId===session.id&&a.studentId===studentId);
    if(!existing){const st=db.students.find(x=>x.id===studentId);if(!st)return;
      db.attendance.push({id:makeId("ATT"),studentId,sessionId:session.id,subjectId:session.subjectId,date:session.date,time:session.endTime||nowTime(),status:"Absent"});absent++}
  });
  session.endTime=nowTime();save();activeSession=null;
  document.getElementById("activeSessionBox").classList.add("hidden");document.getElementById("sessionQR").innerHTML="";
  document.getElementById("scanMsg").textContent=`Attendance session closed. ${absent} student(s) marked Absent.`;
  renderToday();renderReport();
}
function downloadSessionQR(){alert("A subject QR is not required. Each student has one permanent personal QR.");}
function shareSessionQR(){alert("A subject QR is not required. Each student has one permanent personal QR.");}

async function startScanner() {
  if (scanner) return;

  if (!activeSession) {
    return alert("Please select a subject first.");
  }

  if (!window.isSecureContext) {
    return alert("Camera requires HTTPS.");
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return alert("Camera is not supported by this browser.");
  }

  if (typeof Html5Qrcode === "undefined") {
    return alert("QR scanner library is not available offline.");
  }

  scanner = new Html5Qrcode("reader");

  try {
    await scanner.start(
      { facingMode: "environment" },
      {
        fps: 10,
        qrbox: { width: 250, height: 250 }
      },
      text => markAttendance(text),
      () => {}
    );

  } catch (error) {
    console.error("Camera error:", error);

    document.getElementById("scanMsg").textContent =
      "Camera error: " + error.message;

    scanner = null;
  }
}
async function stopScanner(){if(!scanner)return;try{await scanner.stop()}catch(e){}scanner=null}

function markAttendance(qr){
  if(!activeSession)return;
  const student=db.students.find(s=>s.qrId===qr);
  if(!student){document.getElementById("scanMsg").textContent="Unknown student QR.";return}
  if(db.attendance.some(a=>a.studentId===student.id&&a.subjectId===activeSession.subjectId&&a.date===activeSession.date)){document.getElementById("scanMsg").textContent=`Already marked for ${student.name} in this subject today.`;return}
  const now=new Date();
  db.attendance.push({id:makeId("ATT"),studentId:student.id,sessionId:activeSession.id,subjectId:activeSession.subjectId,date:activeSession.date,time:now.toLocaleTimeString(),status:"Present"});
  save();document.getElementById("scanMsg").textContent=`Present: ${student.name} • ${now.toLocaleTimeString()}`;renderToday();renderReport()
}
function renderToday(){
  const rows=db.attendance.filter(a=>a.date===today()).sort((a,b)=>String(b.time).localeCompare(String(a.time)));
  document.getElementById("todayList").innerHTML=rows.map(a=>{const st=db.students.find(s=>s.id===a.studentId),su=db.subjects.find(s=>s.id===a.subjectId);return `<p>✅ <b>${esc(st?.rollNo)} - ${esc(st?.name)}</b> — ${esc(su?.name||"Unknown Subject")} — ${esc(a.time)}</p>`}).join("")||"<p>No attendance yet today.</p>"
}
function renderStudentReportSelect(){
  const el=document.getElementById("reportStudent");if(!el)return;const cur=el.value;el.innerHTML=`<option value="">All Students</option>`+db.students.map(s=>`<option value="${esc(s.id)}">${esc(s.rollNo)} - ${esc(s.name)}</option>`).join("");if(db.students.some(s=>s.id===cur))el.value=cur
}
function filteredAttendance(){
  const from=document.getElementById("fromDate").value,to=document.getElementById("toDate").value,subjectId=document.getElementById("reportSubject").value,studentId=document.getElementById("reportStudent").value;
  return db.attendance.filter(a=>(!from||a.date>=from)&&(!to||a.date<=to)&&(!subjectId||a.subjectId===subjectId)&&(!studentId||a.studentId===studentId))
}
function reportPeriodLabel(){
  const from=document.getElementById("fromDate").value,to=document.getElementById("toDate").value;
  if(from&&to)return `${from} to ${to}`;
  if(from)return `From ${from}`;
  if(to)return `Up to ${to}`;
  return "All dates";
}

function renderReport(){
  const rows=filteredAttendance();renderSummary(rows);const table=document.getElementById("reportTable");
  if(!rows.length){table.innerHTML="<p>No attendance records found.</p>";return}
  table.innerHTML=`<div class="tableWrap"><table><thead><tr><th>Roll</th><th>Name</th><th>Subject</th><th>Date</th><th>Time</th><th>Status</th></tr></thead><tbody>${rows.map(a=>{const st=db.students.find(s=>s.id===a.studentId),su=db.subjects.find(s=>s.id===a.subjectId);return `<tr><td>${esc(st?.rollNo)}</td><td>${esc(st?.name)}</td><td>${esc(su?.name||"")}</td><td>${esc(a.date)}</td><td>${esc(a.time)}</td><td>${esc(a.status === 'Absent' ? 'AB' : a.status)}</td></tr>`}).join("")}</tbody></table></div>`
}
function renderSummary(rows){
  const summary=document.getElementById("summary"),subjectId=document.getElementById("reportSubject").value,studentId=document.getElementById("reportStudent").value,from=document.getElementById("fromDate").value,to=document.getElementById("toDate").value;
  const sessions=db.sessions.filter(s=>(!subjectId||s.subjectId===subjectId)&&(!from||s.date>=from)&&(!to||s.date<=to));
  const students=studentId?db.students.filter(s=>s.id===studentId):db.students;
  if(!students.length){summary.innerHTML="<p>No students found.</p>";return}
  const data=students.map(student=>{const present=rows.filter(a=>a.studentId===student.id&&a.status==="Present").length,total=sessions.filter(se=>(se.studentIds||getSubjectRoster(db.subjects.find(s=>s.id===se.subjectId)||{studentIds:[]}).map(st=>st.id)).includes(student.id)).length,pct=total?((present/total)*100).toFixed(2):"0.00";return{student,present,total,pct}});
  summary.innerHTML=`<p><b>Subject:</b> ${esc(subjectId?((db.subjects.find(s=>s.id===subjectId)||{}).name||""):"All Subjects")} &nbsp; <b>Period:</b> ${esc(reportPeriodLabel())}</p><div class="summaryCards"><div class="summaryCard"><b>Total Classes</b><strong>${sessions.length}</strong></div><div class="summaryCard"><b>Total Students</b><strong>${students.length}</strong></div><div class="summaryCard"><b>Attendance Records</b><strong>${rows.length}</strong></div></div><div class="tableWrap"><table><thead><tr><th>Roll</th><th>Student</th><th>Present</th><th>Total Classes</th><th>Attendance %</th></tr></thead><tbody>${data.map(x=>`<tr><td>${esc(x.student.rollNo)}</td><td>${esc(x.student.name)}</td><td>${x.present}</td><td>${x.total}</td><td><strong>${x.pct}%</strong></td></tr>`).join("")}</tbody></table></div>`
}

function parseCSVLine(line){const r=[];let cur="",quoted=false;for(let i=0;i<line.length;i++){const ch=line[i];if(ch==='"')quoted=!quoted;else if(ch===","&&!quoted){r.push(cur.trim());cur=""}else cur+=ch}r.push(cur.trim());return r}

function importCSV(event) {
  const file = event.target.files?.[0];
  if (!file) return;

 const extension = file.name.split(".").pop().toLowerCase();

if (!["csv", "xlsx", "xls"].includes(extension)) {
  alert("Please select an Excel (.xlsx, .xls) or CSV file.");
  event.target.value = "";
  return;
}

  const reader = new FileReader();

  reader.onload = function (e) {
    try {
      const workbook = XLSX.read(e.target.result, {
        type: "array",
        raw: false
      });

      const sheet = workbook.Sheets[workbook.SheetNames[0]];

      const rows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        defval: "",
        raw: false
      });

      if (rows.length < 2) {
        throw new Error("CSV file is empty or has no student records.");
      }

      const headers = rows[0].map(h =>
        String(h).replace(/^\uFEFF/, "").trim().toLowerCase()
      );

      const rollIndex = headers.findIndex(h =>
        ["rollno", "roll", "roll no", "roll number"].includes(h)
      );

      const nameIndex = headers.findIndex(h =>
        ["name", "student name", "fullname", "full name"].includes(h)
      );

      const classIndex = headers.findIndex(h =>
        ["class", "standard"].includes(h)
      );

      const divisionIndex = headers.findIndex(h =>
        ["division", "section"].includes(h)
      );

      const emailIndex = headers.findIndex(h => h === "email");

      if (rollIndex === -1 || nameIndex === -1) {
        throw new Error(
          "Required columns missing. Please include rollNo and name."
        );
      }

      let added = 0;
      let skipped = 0;

      rows.slice(1).forEach(row => {
        const roll = String(row[rollIndex] ?? "").trim();
        const name = String(row[nameIndex] ?? "").trim();

        if (!roll || !name) {
          skipped++;
          return;
        }

        const duplicate = db.students.some(
          s => String(s.rollNo).trim().toLowerCase() === roll.toLowerCase()
        );

        if (duplicate) {
          skipped++;
          return;
        }

        db.students.push({
          id: makeId("STU"),
          rollNo: roll,
          name: name,
          className: classIndex >= 0
            ? String(row[classIndex] ?? "").trim() : "",
          division: divisionIndex >= 0
            ? String(row[divisionIndex] ?? "").trim() : "",
          email: emailIndex >= 0
            ? String(row[emailIndex] ?? "").trim() : "",
          qrId: "STU-" + crypto.randomUUID()
        });

        added++;
      });

      save();
      renderStudents();
      renderStudentReportSelect();

      alert(
        "Import completed!\n\n" +
        "Students imported: " + added +
        "\nRows skipped: " + skipped
      );

    } catch (error) {
      console.error("CSV Import Error:", error);
      alert("CSV Import Failed:\n" + error.message);
    }

    event.target.value = "";
  };

  reader.onerror = function () {
    alert("Unable to read the CSV file. Please try again.");
    event.target.value = "";
  };

  reader.readAsArrayBuffer(file);
}

function downloadCSVTemplate(){const csv="rollNo,name,class,division,email\n1,Rahul Patil,10,A,rahul@example.com\n2,Priya Shah,10,A,priya@example.com";const a=document.createElement("a");a.href="data:text/csv;charset=utf-8,"+encodeURIComponent(csv);a.download="students_template.csv";a.click()}

function exportExcel(){
  const rows=filteredAttendance(),data=rows.map(a=>{const st=db.students.find(s=>s.id===a.studentId)||{},su=db.subjects.find(s=>s.id===a.subjectId)||{},se=db.sessions.find(s=>s.id===a.sessionId)||{};return{RollNo:st.rollNo||"",Name:st.name||"",Class:st.className||"",Division:st.division||"",Email:st.email||"",Subject:su.name||"",SubjectCode:su.code||"",Session:se.title||"",Date:a.date||"",Time:a.time||"",Status:a.status==="Absent"?"AB":(a.status||"")}});
  const ws=XLSX.utils.json_to_sheet(data),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Attendance");XLSX.writeFile(wb,"subject_wise_attendance.xlsx")
}
function exportPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  
  const subjectId = document.getElementById("reportSubject").value;
  const from = document.getElementById("fromDate").value;
  const to = document.getElementById("toDate").value;
  const studentId = document.getElementById("reportStudent").value;

  const sessions = db.sessions
    .filter(s => (!subjectId || s.subjectId === subjectId) && (!from || s.date >= from) && (!to || s.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.startTime || "").localeCompare(String(b.startTime || "")));

  const students = (studentId ? db.students.filter(s => s.id === studentId) : db.students)
    .filter(st => sessions.some(se => (se.studentIds || getSubjectRoster(db.subjects.find(x => x.id === se.subjectId) || { studentIds: [] }).map(x => x.id)).includes(st.id)));

  if (!sessions.length) {
    alert("No lecture sessions found for the selected filters.");
    return;
  }

  const uniqueDates = [...new Set(sessions.map(s => s.date))];
  const subjectName = subjectId ? (db.subjects.find(s => s.id === subjectId)?.name || "Selected Subject") : "All Subjects";
  const pageLeft = 10, pageRight = 287, pageWidth = pageRight - pageLeft, top = 31, rowH = 8, bottom = 194;
  
  const textWidth = (value, size = 7) => {
    doc.setFontSize(size);
    return doc.getTextWidth(String(value ?? ""));
  };

  const getStatus = (st, date, eligible) => {
    const dateSessions = eligible.filter(se => se.date === date);
    if (!dateSessions.length) return "—";
    if (dateSessions.some(se => db.attendance.some(a => a.sessionId === se.id && a.studentId === st.id && a.status === "Present"))) return "P";
    return dateSessions.every(se => !!se.endTime) ? "AB" : "—";
  };

  // Split date columns into groups that fit the page
  const dateGroups = [];
  let current = [];
  uniqueDates.forEach(date => {
    const candidate = [...current, date];
    const widths = [
      Math.max(18, ...students.map(st => textWidth(st.rollNo, 7) + 4)),
      Math.max(25, ...students.map(st => textWidth(st.name, 7) + 4)),
      ...candidate.map(d => Math.max(17, textWidth(d, 7) + 6)),
      Math.max(20, textWidth("Attendance %", 7) + 6)
    ];
    const total = widths.reduce((a, b) => a + b, 0);
    if (current.length && total > pageWidth) {
      dateGroups.push(current);
      current = [date];
    } else {
      current = candidate;
    }
  });
  if (current.length) dateGroups.push(current);

  dateGroups.forEach((dates, pageIndex) => {
    if (pageIndex) doc.addPage();
    
    // Title in pure black
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(0, 0, 0);
    doc.text("New_DATE-WISE ATTENDANCE REPORT", pageLeft, 15);
    
    // Subtitle in pure black
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(0, 0, 0);
    doc.text(`Subject: ${subjectName}    Period: ${reportPeriodLabel()}    Date group ${pageIndex + 1}/${dateGroups.length}`, pageLeft, 22);

    const headers = ["Roll No", "Student Name", ...dates, "Attendance %"];
    const rows = students.map(st => {
      const eligible = sessions.filter(se => (se.studentIds || getSubjectRoster(db.subjects.find(x => x.id === se.subjectId) || { studentIds: [] }).map(x => x.id)).includes(st.id));
      const present = eligible.filter(se => db.attendance.some(a => a.sessionId === se.id && a.studentId === st.id && a.status === "Present")).length;
      const pct = eligible.length ? (present / eligible.length * 100).toFixed(1) + "%" : "N/A";
      return { values: [st.rollNo || "", st.name || "", ...dates.map(date => getStatus(st, date, eligible)), pct], eligible, pct };
    });

    const widths = headers.map((h, i) => {
      const contentMax = rows.reduce((m, r) => Math.max(m, textWidth(r.values[i], 7)), textWidth(h, 7));
      return Math.max(i === 1 ? 25 : i >= 2 && i < headers.length - 1 ? 17 : 18, contentMax + 5);
    });
    const total = widths.reduce((a, b) => a + b, 0);
    const scale = Math.min(1, pageWidth / total);
    const fitted = widths.map(w => w * scale);

    // Header: White fill, dark border, pure black bold text
    const drawHeader = (y) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(0, 0, 0);       // Pure black text
      doc.setFillColor(255, 255, 255); // Pure white background
      doc.setDrawColor(150);           // Clear gray border so header box is visible

      let x = pageLeft;
      headers.forEach((h, i) => {
        doc.rect(x, y, fitted[i], rowH, "FD"); // Fill and Draw border
        doc.text(String(h), x + 1.5, y + 5.2, { maxWidth: fitted[i] - 3 });
        x += fitted[i];
      });

      doc.setFont("helvetica", "normal");
    };

    let y = top;
    drawHeader(y);
    y += rowH;

    // Body rows: Pure black text
    doc.setTextColor(0, 0, 0);
    rows.forEach(r => {
      if (y + rowH > bottom) {
        doc.addPage();
        y = 15;
        drawHeader(y);
        y += rowH;
      }
      let x = pageLeft;
      doc.setFontSize(7);
      doc.setDrawColor(190);
      r.values.forEach((v, i) => {
        doc.rect(x, y, fitted[i], rowH);
        doc.text(String(v ?? ""), x + 1.5, y + 5.2, { maxWidth: Math.max(1, fitted[i] - 3) });
        x += fitted[i];
      });
      y += rowH;
    });

    // Legend in pure black
    doc.setFontSize(7);
    doc.setTextColor(0, 0, 0);
    doc.text("Legend: P = Present, AB = Absent, — = Pending / no session. Attendance % = present lectures / eligible lectures.", pageLeft, Math.min(y + 7, 202));
  });

  doc.save("Date_wise_attendance_report.pdf");
}

function downloadBackup(){const a=document.createElement("a");a.href="data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(db,null,2));a.download=`attendance_backup_${today()}.json`;a.click()}
function restoreBackup(event){
  const file=event.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const r=JSON.parse(reader.result);if(!r.students||!r.subjects||!r.sessions||!r.attendance)throw Error("Invalid");if(!confirm("Restore this backup?\n\nCurrent browser data will be replaced."))return;db=r;save();renderStudents();renderSubjects();renderSubjectSelects();renderStudentReportSelect();renderReport();alert("Backup restored successfully.")}catch(e){alert("Invalid backup file.")}};reader.readAsText(file)
}
function setDefaultDates(){document.getElementById("fromDate").value=new Date(Date.now()-30*86400000).toISOString().slice(0,10);document.getElementById("toDate").value=today()}

document.addEventListener("DOMContentLoaded",()=>{
  ["fromDate","toDate","reportSubject","reportStudent"].forEach(id=>document.getElementById(id).addEventListener("change",renderReport));
  if(isTeacherLoggedIn()){document.getElementById("loginPage").classList.add("hidden");document.getElementById("appShell").classList.remove("hidden");initialiseApplication()}
});
