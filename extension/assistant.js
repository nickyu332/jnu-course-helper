(() => {
'use strict';
if (location.origin !== 'https://jwxk.jnu.edu.cn' || window !== top ||
    document.querySelector('#jnu-community,#zh-course-helper')) return;
const host = document.createElement('div');
host.id = 'jnu-community';
host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483646';
document.body.append(host);
const ui = host.attachShadow({mode:'closed'});
ui.innerHTML = '<style>'+
  '*{box-sizing:border-box}section{width:min(350px,94vw);font:14px/1.55 system-ui,sans-serif;color:#163249;background:white;border-radius:15px;box-shadow:0 8px 44px #12283e40;border:1px solid #cad7df;overflow:hidden}'+
  'header,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:7px}header{padding:11px 15px;color:white;background:#10354a}main{padding:14px;max-height:78vh;overflow:auto}fieldset{padding:0;border:none;margin:0}'+
  'button,textarea,input,select{font:inherit;border:1px solid #c5d3dd;border-radius:7px;background:white;color:inherit;padding:7px}button{cursor:pointer;font-weight:600}button:disabled{opacity:.45;cursor:default}header button{background:transparent;border:none;padding:2px}'+
  'textarea,input,select{width:100%;display:block;margin:4px 0 10px}textarea{resize:vertical;font:15px/1.55 monospace}label{display:block;font-weight:600}small{color:#506879;font-size:12px;font-weight:400}nav label:first-child{flex:1}footer button{flex:1}#go{background:#006f63;color:white;border:none;flex:1.6}#stop{color:#a03129}'+
  'pre{white-space:pre-wrap;font:13px/1.6 system-ui;background:#eef5f6;padding:10px;margin:10px 0 0;border-radius:7px;max-height:140px;overflow:auto}</style>'+
  '<section><header><b>暨大选课　/　社区版</b><button id="fold">收起</button></header><main>'+
  '<fieldset disabled><label>教学班号 <small>每行一个，可在后面空格加课程号</small><textarea rows="3" maxlength="500" placeholder="10 位班号　可选 8 位课程号" spellcheck="false"></textarea></label>'+
  '<nav><label>启动时间 <small>本机时间，留空立即</small><input type="datetime-local" step="1"></label>'+
  '<label>缓冲<select><option value="300">0.3 秒</option><option value="0">无</option><option value="500">0.5 秒</option><option value="1000">1 秒</option></select></label></nav></fieldset>'+
  '<footer><button id="check">预查</button><button id="go">一键加选</button><button id="stop" disabled>停止</button></footer>'+
  '<pre role="status">正在读取设置</pre><small>只加不退 · 自动确认匹配的加选提示<br>请保持登录、页面前台，勿刷新或同时操作。</small></main></section>';
const $ = q => ui.querySelector(q);
const [list,time,delay,go,stop,preview,form] =
  ['textarea','input','select','#go','#stop','#check','fieldset'].map($);
const say = text => { $('pre').textContent = text; };
const fail = text => { throw Error(text); };
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
let task;
function busy(value) {
  form.disabled = go.disabled = preview.disabled = value;
  stop.disabled = !value;
}
busy(true);
$('#fold').onclick = e => {
  const hidden = $('main').hidden = !$('main').hidden;
  e.target.textContent = hidden ? '展开' : '收起';
};
chrome.storage.local.get(['targets','delay']).then(saved => {
  list.value = saved.targets || '';
  delay.value = saved.delay || '300';
  busy(false);
  say('班号自动保存在本机。预查仅查找，不提交。');
}).catch(() => say('无法读取设置，请刷新。'));
form.oninput = () => {
  go.textContent = time.value ? '定时加选' : '一键加选';
  chrome.storage.local.set({targets:list.value,delay:delay.value})
    .catch(() => say('本机保存失败，请勿刷新。'));
};
function parse() {
  const rows = list.value.trim().normalize('NFKC').split(/\n+/);
  if (rows.length > 10) fail('每次最多 10 个班。');
  const seen = new Set();
  return rows.map((line,i) => {
    const m = /^(\d{10})(?:\s+(\d{8}))?$/.exec(line.trim());
    if (!m || seen.has(m[1])) fail('第 '+(i+1)+' 行格式错误或班号重复。');
    seen.add(m[1]);
    return {id:m[1],code:m[2]};
  });
}
function guard() {
  if (task.cancel || document.hidden || document.querySelector('#zh-course-helper'))
    fail('已停止，请核实已选课程。');
  if (document.querySelector('input[autocomplete="one-time-code"]') ||
      /验证码|滑块验证|安全验证|登录失效|重新登录|访问频繁/.test(document.body.innerText))
    fail('请先处理系统验证或登录提示。');
}
function locate(c) {
  const hits = new Set();
  const it = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for (let n; (n=it.nextNode());) {
    if (!ids(n.data.normalize('NFKC')).includes(c.id) || !visible(n.parentElement)) continue;
    for (let e=n.parentElement; e && e!==document.body; e=e.parentElement) {
      if (e.closest(dialogSelector)) break;
      const raw=e.innerText.normalize('NFKC');
      if (raw.length>700 || ids(raw).some(id=>id!==c.id)) break;
      if (e.matches('tr,[role=row],.course-row') ||
          /可选|满员|已满|已选|退选|加选|选课|选择/.test(raw)) {
        const codes=raw.match(/(?<!\d)\d{8}(?!\d)/g)||[];
        if (c.code && codes.length && !codes.includes(c.code)) fail('课程号不符。');
        hits.add(e);
        break;
      }
    }
  }
  if (hits.size>1) fail('匹配到多个班级位置。');
  return [...hits][0];
}
async function find(c) {
  guard();
  if (dialogs().length) fail('请先处理页面弹窗。');
  const row=locate(c);
  if (row) return row;
  if (!(c.code && expand(c))) {
    const fields=all(document,'input[placeholder]').filter(e =>
      !e.disabled && !e.readOnly && /^(text|search)$/.test(e.type) &&
      (/班号|班级编号|教学班编号/.test(e.placeholder) || (c.code && /课程编号|课程号/.test(e.placeholder))));
    if (fields.length!==1) return;
    const field=fields[0];
    const controls=buttons(field.parentElement.parentElement,/^(查询|搜索)$/);
    if (controls.length!==1 || disabled(controls[0])) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,
      /班号|班级编号|教学班编号/.test(field.placeholder)?c.id:c.code);
    for (const type of ['input','change']) field.dispatchEvent(new Event(type,{bubbles:true}));
    controls[0].click();
  }
  let expanded=false;
  for (let i=0;i<35;i++) {
    await sleep(150);
    guard();
    if (dialogs().length) fail('请查看系统提示。');
    const found=locate(c);
    if (found) return found;
    if (!expanded && i>=2 && c.code) expanded=!!expand(c);
  }
}
function inspect(row) {
  const s=txt(row);
  if (/退选|退课|已选中|已报名|已选$/.test(s)) return '已有选课记录，跳过';
  if (/换班|改选|替换|删除|候补|不可选|不能选|不允许|冲突|未开放|不符合|不满足|限制选课/.test(s)) return '受限';
  const seats=capacity(row);
  if (/满员|已满|无余量|名额不足|(?:余位|剩余|余量):?0(?!\d)/.test(s) ||
      (seats && seats.used>=seats.max)) return '满员';
  const b=buttons(row,/^(选课|选择|加选|选定|选此班|选此教学班|报名选课|选入)$/);
  if (b.length===1 && !disabled(b[0])) return b[0];
  if (!b.length && /可选/.test(s) && !row.matches('tr,[role=row]') &&
      !disabled(row) && getComputedStyle(row).cursor==='pointer') return row;
  return '请手动展开并核对操作';
}
const danger=/退选|退课|取消选课|替换|改选|换班|删除|放弃|覆盖|全部|批量|其他课程|协议|缴费|收费|支付|不可逆|风险|警告|异常|失败|超时|冲突|限制|已满|验证|禁止|不允许|无法|不足|未开放|频繁|候补/;
function matches(s,tx) {
  if (danger.test(s) || Date.now()-tx.at>5000 || tx.confirmed ||
      !/(确认|确定|是否)(要|确认|继续|提交|进行|确定)*(加选|选)|选课确认/.test(s)) return false;
  const numbers=s.match(/\d{8,}/g)||[];
  if (numbers.length) return numbers.every(n=>n===tx.c.id || n===tx.c.code) && numbers.includes(tx.c.id);
  return locate(tx.c)===tx.row &&
    /^(?:系统提示|提示|温馨提示)?[:：]?(?:您|你)?(?:确认|确定|是否)(?:要|确认|继续|提交|确定)*(?:选择|选课|加选|选定|选)(?:该|这|此|本)?(?:门|个)?(?:课|课程|班级|教学班|班)?(?:吗)?[?。!]*$/.test(s);
}
const success=(s,c)=>!danger.test(s) && ids(s).every(n=>n===c.id) &&
  /选课成功|加选成功|成功选课|成功加选/.test(s);
function click(tx,button) {
  guard();
  function native(e) {
    const s=compact(e.detail);
    if (e.type.endsWith('alert') && success(s,tx.c)) tx.receipt=true;
    else if (e.type.endsWith('confirm') && matches(s,tx)) tx.confirmed=true;
    else { task.cancel=true; return; }
    e.preventDefault();
  }
  const events=['jnu-community:confirm','jnu-community:alert'];
  for (const e of events) document.addEventListener(e,native);
  try {
    document.dispatchEvent(new Event('jnu-community:begin'));
    button.click();
  } finally {
    document.dispatchEvent(new Event('jnu-community:end'));
    for (const e of events) document.removeEventListener(e,native);
  }
}
const notices=()=>all(document,'[role=alert],.el-message,.toast,.ant-message,.ivu-message,.el-notification,.layui-layer-msg').map(txt);
async function submit(c,row,button) {
  const tx={c,row,at:Date.now()};
  const before=notices();
  if (before.some(s=>danger.test(s))) fail('请先检查原页面提示。');
  if (locate(c)!==row || inspect(row)!==button || dialogs().length) fail('页面已变化。');
  task.sent=true;
  click(tx,button);
  for (let i=0;i<80;i++) {
    await sleep(120);
    guard();
    const boxes=dialogs();
    const fresh=notices().filter(s=>!before.includes(s));
    if (boxes.length>1 || fresh.some(s=>danger.test(s))) fail('系统提示异常。');
    if (boxes.length) {
      const box=boxes[0];
      if (box===tx.last && txt(box)===tx.text) continue;
      const copy=box.cloneNode(true);
      copy.querySelectorAll('button,[role=button],input').forEach(el=>el.remove());
      const s=compact(copy.textContent);
      if (success(s,c)) tx.receipt=true;
      else if (matches(s,tx)) tx.confirmed=true;
      else fail('弹窗未匹配，未自动确认。');
      const ok=buttons(box,/^(确定|是|确认|确认选课|确认加选|确定选课|知道了|我知道了)$/);
      if (ok.length!==1 || disabled(ok[0])) fail('请手动核对弹窗。');
      tx.last=box;
      tx.text=txt(box);
      click(tx,ok[0]);
      continue;
    }
    const current=locate(c);
    if (tx.receipt || fresh.some(s=>success(s,c)) ||
        (current && /退选|已选中|已选$/.test(txt(current)))) {
      task.sent=false;
      return '收到成功提示或已选标记';
    }
  }
  fail('结果未明确，停止后续提交。');
}
stop.onclick=()=>{ if(task) task.cancel=true; };
document.addEventListener('visibilitychange',()=>{ if(task && document.hidden) task.cancel=true; });
document.addEventListener('click',e=>{
  if (task && e.isTrusted && !e.composedPath().includes(host)) task.cancel=true;
},true);
async function run(check) {
  const log=[];
  task={};
  busy(true);
  try {
    const queue=parse();
    const start=time.value ? new Date(time.value).getTime() : Date.now();
    if (!check && (!time.validity.valid || !Number.isFinite(start) || (time.value && start<=Date.now()))) fail('请填未来时间或清空。');
    const due=start+Number(delay.value);
    while (!check && Date.now()<due) {
      guard();
      const ms=due-Date.now();
      say('等待启动 · 还剩 '+Math.ceil(ms/1000)+' 秒\n'+queue.map(c=>c.id).join(' → '));
      await sleep(Math.min(250,ms));
    }
    if (!check && Date.now()-due>5000) fail('错过启动时间，请重新操作。');
    for (const c of queue) {
      say([...log,c.id+' · 查找中'].join('\n'));
      const row=await find(c);
      guard();
      const result=row?inspect(row):'未找到，请展开班级或补课程号';
      const label=typeof result==='string'?result:check?'找到加选控件':await submit(c,row,result);
      log.push(c.id+' · '+label);
      say(log.join('\n'));
      if (c!==queue.at(-1)) await sleep(400);
    }
    say(log.join('\n')+(check?'\n预查结束，未提交。':'\n结束，请核对已选课表。'));
  } catch(e) {
    say($('pre').textContent+'\n'+e.message+(task.sent?' 已点击，请核对课表，勿重复提交。':''));
  } finally {
    task=null;
    busy(false);
  }
}
for (const [button,check] of [[go,false],[preview,true]]) {
  button.onclick=e=>{
    if (!e.isTrusted || task) return;
    navigator.locks.request('zh-jnu-2027-spring-enrollment',{ifAvailable:true},
      lock=>lock?run(check):say('另一标签正在执行。'));
  };
}
})();
