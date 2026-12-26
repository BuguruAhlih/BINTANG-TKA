/* BuguruAshlih TKA — frontend starter.
   Security note: jawaban benar tidak pernah diambil dari browser. Penilaian dilakukan oleh Edge Function. */
const cfg = window.APP_CONFIG || {};
const clientReady = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_URL.includes("PROJECT_REF"));
const sb = clientReady ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const $ = id => document.getElementById(id);
let currentUser = null, currentProfile = null, currentPackage = null, examSession = null;
let questions = [], answers = {}, flagged = new Set(), currentIndex = 0, timerHandle = null;

function toast(msg){$('toast').textContent=msg;$('toast').classList.remove('hidden');setTimeout(()=>$('toast').classList.add('hidden'),3000)}
function showLogin(){ $('authModal').classList.remove('hidden'); $('authMessage').textContent=clientReady?'':'Konfigurasi Supabase belum diisi. Salin config.example.js menjadi config.js.'}
function hideLogin(){ $('authModal').classList.add('hidden') }
$('loginNav').onclick=showLogin; $('startBtn').onclick=showLogin; $('closeModal').onclick=hideLogin;
$('loginForm').onsubmit=async e=>{e.preventDefault();if(!sb){$('authMessage').textContent='Isi konfigurasi Supabase terlebih dahulu.';return}
  const {data,error}=await sb.auth.signInWithPassword({email:$('email').value,password:$('password').value});
  if(error){$('authMessage').textContent=error.message;return} await loadUser(data.user);hideLogin();
};
$('logoutBtn').onclick=async()=>{if(sb)await sb.auth.signOut();location.reload()};
document.querySelectorAll('.side-link[data-view]').forEach(b=>b.onclick=()=>renderView(b.dataset.view));
async function loadUser(user){
 currentUser=user;
 const {data,error}=await sb.from('profiles').select('id,full_name,role,school_id,class_id').eq('id',user.id).single();
 if(error){toast('Profil belum tersedia. Minta admin membuat profil akun.');return}
 currentProfile=data;$('userName').textContent=data.full_name;$('userRole').textContent=data.role;$('avatarInitial').textContent=(data.full_name||'U')[0].toUpperCase();$('headAvatar').textContent=(data.full_name||'U')[0].toUpperCase();
 $('appShell').classList.remove('hidden');document.querySelectorAll('.teacher-only').forEach(x=>x.classList.toggle('hidden',!['teacher','super_admin'].includes(data.role)));document.querySelectorAll('.admin-only').forEach(x=>x.classList.toggle('hidden',data.role!=='super_admin'));
 document.querySelector('main').classList.add('hidden');document.querySelector('.topbar').classList.add('hidden');document.querySelector('footer').classList.add('hidden');
 await renderView('overview');
}
async function renderView(view){
 if(!currentProfile)return;
 $('viewTitle').textContent=({overview:'Ringkasan belajar',packages:'Paket simulasi',history:'Riwayat hasil',students:'Monitoring siswa',manage:'Manajemen paket'})[view]||'Dashboard';
 if(view==='overview')return overview();
 if(view==='packages')return packagesView();
 if(view==='history')return historyView();
 if(view==='students')return studentsView();
 if(view==='manage')return manageView();
}
async function overview(){
 const {data:results=[]}=await sb.from('exam_results').select('score,completed_at,package_id').eq('student_id',currentUser.id).order('completed_at',{ascending:false});
 const avg=results.length?Math.round(results.reduce((a,b)=>a+Number(b.score||0),0)/results.length):0, best=results.length?Math.max(...results.map(r=>Number(r.score||0))):0;
 $('viewContent').innerHTML=`<div class="dashboard-grid"><div class="stat-card"><small>Simulasi selesai</small><strong>${results.length}</strong><span>Terus berlatih!</span></div><div class="stat-card"><small>Nilai terakhir</small><strong>${results.length?results[0].score:'—'}</strong><span>Skor terbaru</span></div><div class="stat-card"><small>Nilai tertinggi</small><strong>${results.length?best:'—'}</strong><span>Pencapaian terbaik</span></div><div class="stat-card"><small>Rata-rata nilai</small><strong>${results.length?avg:'—'}</strong><span>Akumulasi hasil</span></div></div><div class="panel"><h3>Mulai perjalanan belajarmu</h3><p>Pilih paket simulasi yang tersedia. Jawaban akan tersimpan selama sesi ujian berlangsung.</p><button class="btn btn-primary" onclick="renderView('packages')">Lihat paket simulasi →</button></div>`;
}
async function packagesView(){
 const {data,error}=await sb.from('packages').select('id,title,description,duration_minutes,is_published').eq('is_published',true).order('created_at');
 $('viewContent').innerHTML=error?`<div class="panel">Gagal memuat paket: ${esc(error.message)}</div>`:`<div class="package-list">${(data||[]).map((p,i)=>`<div class="package-card"><div class="package-number">${String(i+1).padStart(2,'0')}</div><h3>${esc(p.title)}</h3><p>${esc(p.description||'Simulasi TKA')}</p><p>◷ ${p.duration_minutes} menit</p><button onclick="beginExam('${p.id}')">Mulai simulasi →</button></div>`).join('')||'<div class="empty-card">Belum ada paket yang dipublikasikan.</div>'}</div>`;
}
async function beginExam(packageId){
 const {data:pkg,error}=await sb.from('packages').select('*').eq('id',packageId).single();if(error)return toast(error.message);
 // Backend hanya mengirim soal dan opsi publik; tidak ada answer_key.
 const {data:qs,error:qerr}=await sb.from('questions_public').select('id,package_id,subject_id,question_text,question_type,stimulus,options,position,points').eq('package_id',packageId).order('position');
 if(qerr)return toast(qerr.message);if(!qs?.length)return toast('Paket belum memiliki soal.');
 currentPackage=pkg;questions=qs;answers={};flagged=new Set();currentIndex=0;
 const {data:session, error:serr}=await sb.from('exam_sessions').insert({student_id:currentUser.id,package_id:packageId,status:'in_progress',started_at:new Date().toISOString()}).select().single();
 if(serr)return toast(serr.message);examSession=session;
 renderExam();startTimer(new Date(session.started_at).getTime()+pkg.duration_minutes*60000);
}
function renderExam(){
 $('viewTitle').textContent=currentPackage.title;$('viewContent').innerHTML=`<div class="exam-layout"><div class="question-card" id="questionArea"></div><aside class="exam-side"><div class="eyebrow">SISA WAKTU</div><div class="timer" id="timer">--:--</div><p class="muted">Navigasi soal</p><div class="number-grid" id="numberGrid"></div><p class="muted">Hijau: terjawab · Abu: belum</p><button class="btn btn-primary full" onclick="confirmFinish()">Selesaikan ujian</button></aside></div>`;drawQuestion();
}
function drawQuestion(){
 const q=questions[currentIndex], chosen=answers[q.id];let opts=q.options||[];
 $('questionArea').innerHTML=`<div class="eyebrow">${esc(q.subject_name||'SIMULASI TKA')} · SOAL ${currentIndex+1} DARI ${questions.length}</div><h2>Nomor ${currentIndex+1}</h2>${q.stimulus?`<div class="panel">${esc(q.stimulus)}</div>`:''}<p>${esc(q.question_text)}</p><div>${opts.map((o,i)=>{let checked=Array.isArray(chosen)?chosen.includes(o.id):chosen===o.id;return `<label class="option"><input type="${q.question_type==='multiple_choice'?'radio':'checkbox'}" name="answer" value="${o.id}" ${checked?'checked':''} onchange="setAnswer('${q.id}','${o.id}','${q.question_type}')"><span><b>${String.fromCharCode(65+i)}.</b> ${esc(o.text)}</span></label>`}).join('')}</div><div class="action-row"><button class="secondary" onclick="flagQuestion()">${flagged.has(q.id)?'★ Ditandai':'☆ Tandai'}</button><div><button class="secondary" onclick="moveQuestion(-1)" ${currentIndex===0?'disabled':''}>← Sebelumnya</button> <button class="success" onclick="moveQuestion(1)">${currentIndex===questions.length-1?'Tinjau':'Berikutnya →'}</button></div></div>`;
 $('numberGrid').innerHTML=questions.map((x,i)=>`<button class="${answers[x.id]?'answered':''} ${i===currentIndex?'current':''}" onclick="goQuestion(${i})">${i+1}${flagged.has(x.id)?' ★':''}</button>`).join('');
}
async function setAnswer(qid,oid,type){
 if(type==='multiple_choice')answers[qid]=oid;else{let a=answers[qid]||[];answers[qid]=a.includes(oid)?a.filter(x=>x!==oid):[...a,oid]}
 const {error}=await sb.from('student_answers').upsert({session_id:examSession.id,question_id:qid,answer:answers[qid]},{onConflict:'session_id,question_id'});if(error)toast('Gagal menyimpan jawaban: '+error.message);drawQuestion();
}
function moveQuestion(delta){currentIndex=Math.max(0,Math.min(questions.length-1,currentIndex+delta));drawQuestion()}
function goQuestion(i){currentIndex=i;drawQuestion()}
function flagQuestion(){let id=questions[currentIndex].id;flagged.has(id)?flagged.delete(id):flagged.add(id);drawQuestion()}
function startTimer(deadline){clearInterval(timerHandle);const tick=()=>{let left=Math.max(0,deadline-Date.now());$('timer').textContent=String(Math.floor(left/60000)).padStart(2,'0')+':'+String(Math.floor(left/1000)%60).padStart(2,'0');if(left<=0){clearInterval(timerHandle);finishExam(true)}};tick();timerHandle=setInterval(tick,1000)}
async function confirmFinish(){if(confirm('Akhiri simulasi sekarang? Jawaban yang sudah tersimpan akan dikoreksi.'))finishExam(false)}
async function finishExam(auto){
 if(!examSession)return;clearInterval(timerHandle);
 const {data,error}=await sb.functions.invoke('submit-exam',{body:{session_id:examSession.id}});
 if(error){toast('Penilaian gagal: '+error.message);return}
 examSession=null;$('viewTitle').textContent='Hasil simulasi';
 $('viewContent').innerHTML=`<div class="panel"><div class="eyebrow">SIMULASI SELESAI</div><h2 style="font-size:42px;color:#2864d7">${data.score}</h2><h3>Selamat, kamu telah menyelesaikan simulasi!</h3><p>Benar: ${data.correct_count} · Salah: ${data.wrong_count} · Tidak dijawab: ${data.unanswered_count}</p><p>Durasi: ${data.duration_seconds} detik</p><button class="btn btn-primary" onclick="renderView('history')">Lihat riwayat</button></div>`;
}
async function historyView(){
 const {data,error}=await sb.from('exam_results').select('id,score,correct_count,wrong_count,unanswered_count,completed_at,packages(title)').eq('student_id',currentUser.id).order('completed_at',{ascending:false});
 $('viewContent').innerHTML=error?`<div class="panel">${esc(error.message)}</div>`:`<div class="panel table-wrap"><table><thead><tr><th>Paket</th><th>Nilai</th><th>Benar</th><th>Salah</th><th>Tidak dijawab</th><th>Tanggal</th></tr></thead><tbody>${(data||[]).map(r=>`<tr><td>${esc(r.packages?.title||'Paket')}</td><td><b>${r.score}</b></td><td>${r.correct_count}</td><td>${r.wrong_count}</td><td>${r.unanswered_count}</td><td>${new Date(r.completed_at).toLocaleDateString('id-ID')}</td></tr>`).join('')||'<tr><td colspan="6">Belum ada hasil simulasi.</td></tr>'}</tbody></table></div>`;
}
async function studentsView(){
 const {data,error}=await sb.from('teacher_class_results').select('*');
 $('viewContent').innerHTML=error?`<div class="panel">Monitoring belum tersedia: ${esc(error.message)}</div>`:`<div class="panel table-wrap"><table><thead><tr><th>Siswa</th><th>Kelas</th><th>Paket</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${(data||[]).map(r=>`<tr><td>${esc(r.student_name)}</td><td>${esc(r.class_name||'-')}</td><td>${esc(r.package_title)}</td><td>${r.score??'-'}</td><td>${esc(r.status||'-')}</td></tr>`).join('')||'<tr><td colspan="5">Belum ada data siswa.</td></tr>'}</tbody></table></div>`;
}
async function manageView(){
 $('viewContent').innerHTML=`<div class="panel"><h3>Buat paket simulasi</h3><form id="packageForm" class="manage-form"><label>Nama paket <input id="pTitle" required></label><label>Deskripsi <input id="pDesc"></label><label>Durasi (menit) <input id="pDuration" type="number" min="1" value="90"></label><button class="btn btn-primary">Simpan paket</button></form><p class="muted">Setelah dibuat, soal dan kunci jawaban dikelola melalui Supabase Studio atau modul admin lanjutan.</p></div>`;
 $('packageForm').onsubmit=async e=>{e.preventDefault();const {error}=await sb.from('packages').insert({title:$('pTitle').value,description:$('pDesc').value,duration_minutes:Number($('pDuration').value),is_published:false,created_by:currentUser.id});if(error)toast(error.message);else{toast('Paket tersimpan sebagai draft.');renderView('packages')}};
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
if(sb)sb.auth.getSession().then(({data})=>{if(data.session)loadUser(data.session.user)});
else console.warn('Supabase belum dikonfigurasi. Landing page tetap dapat dilihat.');
window.beginExam=beginExam;window.renderView=renderView;window.setAnswer=setAnswer;window.moveQuestion=moveQuestion;window.goQuestion=goQuestion;window.flagQuestion=flagQuestion;window.confirmFinish=confirmFinish;window.finishExam=finishExam;