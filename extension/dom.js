const compact=s=>(s||'').normalize('NFKC').replace(/\s/g,'');
const txt=e=>compact(e?.innerText||e?.value);
const visible=e=>e && e.getClientRects().length>0 && getComputedStyle(e).visibility==='visible' && getComputedStyle(e).opacity!=='0';
const all=(e,q)=>Array.from(e.querySelectorAll(q)).filter(visible);
const dialogSelector='dialog[open],[role=dialog],[role=alertdialog],.layui-layer,.modal,.el-message-box,.el-dialog,.el-popconfirm,.ant-modal-content,.ant-popover-inner,.ivu-modal-content,.ivu-poptip-confirm .ivu-poptip-inner,.v-dialog--active,.van-dialog,.swal2-popup,.vxe-modal--box,.arco-modal,.weui-dialog';
function dialogs(){
  const nodes=all(document,dialogSelector);
  return nodes.filter(x=>!nodes.some(y=>x!==y && x.contains(y)));
}
const controls='button,a,[role=button],input[type=button],input[type=submit],span,div,label';
function buttons(e,pattern){
  return all(e,controls).filter(x=>pattern.test(txt(x)) && (x.matches('button,a,[role=button],input') || getComputedStyle(x).cursor==='pointer'))
   .filter((x,i,list)=>!list.some(y=>x!==y && y.contains(x)));
}
const disabled=e=>!!e.closest('[disabled],[aria-disabled=true],.disabled,.is-disabled') || ['none'].includes(getComputedStyle(e).pointerEvents) || getComputedStyle(e).cursor==='not-allowed';
const ids=s=>s.match(/\d{10,}/g)||[];
// Keep cell boundaries when reading ratios. The classroom often ends in digits.
function capacity(row){
  const label=all(row,'td,span,div,small').find(x=>/^\d+\/\d+人?(?:可选|已满|满员)?$/.test(txt(x)));
  const text=(label||row).innerText.normalize('NFKC');
  const match=text.match(/(?:^|[^\d])(\d+)\s*\/\s*(\d+)\s*人?\s*(?:可选|已满|满员|教学班详情|选择|选课|加选|$)/);
  return match ? {used:Number(match[1]),max:Number(match[2])} : null;
}
function expand(c){
  const rows=all(document,'tr,[role=row],.el-table__row,.course-item,.course-row').filter(row=>(row.innerText.match(/\d{8,}/g)||[]).includes(c.code) && !ids(row.innerText).length);
  if(rows.length!==1)return;
  const ctl=all(rows[0],'[aria-expanded=false],.el-table__expand-icon:not(.el-table__expand-icon--expanded),.ant-table-row-expand-icon-collapsed,.ivu-table-cell-expand:not(.ivu-table-cell-expand-expanded),.glyphicon-chevron-down,.el-icon-arrow-down,.el-icon-d-arrow-right,.fa-angle-double-down,.ivu-icon-ios-arrow-down,.ivu-icon-ios-arrow-dropdown,[class*="double-down"],[class*="down-circle"],[class*="angle-double-down"],[class*="double-arrow-down"],[class*="arrow-down-bold"]');
  const outer=ctl.filter(x=>!ctl.some(y=>x!==y && y.contains(x)));
  if(outer.length===1 && !disabled(outer[0])){outer[0].click();return true}
}
