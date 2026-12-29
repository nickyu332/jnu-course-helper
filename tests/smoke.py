"""Offline DOM fixtures. No network, personal data or enrollment."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / 'extension'
source = '\n'.join((root / f).read_text('utf8') for f in ['native.js','dom.js','assistant.js'])
source = source.replace("location.origin !== 'https://jwxk.jnu.edu.cn'", "location.protocol !== 'file:'").replace("mode:'closed'", "mode:'open'")
fixture = """<!doctype html><meta charset=utf-8>
<table><tr><td>1000000001</td><td>满员</td></tr>
<tr id="target"><td>[1000000002]张…</td><td>1/12</td><td><button id="pick">加选</button></td></tr></table>
<dialog id="box"><p>是否选择该教学班？</p><button id="ok">确认</button><button>取消</button></dialog>
<script>
window.calls=0;window.done=0;
pick.onclick=()=>{calls++;box.showModal()};
ok.onclick=()=>{done++;box.close();pick.textContent='退选'};
window.chrome.storage={local:{get:async()=>JSON.parse(localStorage.settings||'{}'),set:async s=>localStorage.settings=JSON.stringify(s)}};
</script>"""
with TemporaryDirectory() as d, sync_playwright() as w:
    path = Path(d) / 'fixture.html'
    path.write_text(fixture,encoding='utf8')
    b = w.chromium.launch(channel="chrome",chromium_sandbox=True)
    page = b.new_page()
    page.route('**/*',lambda r:r.continue_() if r.request.url.startswith('file:') else r.abort())
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda dialog:dialog.dismiss())
    page.set_default_timeout(3500)
    status=page.locator('pre')
    def load(ids='1000000002'):
        page.goto(path.as_uri())
        page.add_script_tag(content=source)
        if ids:
            page.locator('textarea').fill(ids)
    def run(message, counts, key='go'):
        page.locator('#'+key).click()
        expect(status).to_contain_text(message)
        assert page.evaluate('[calls,done]')==counts
        print(message,counts)
    load('1000000001\n1000000002')
    run('预查结束',[0,0],'check')
    load(None)
    expect(page.locator('textarea')).to_have_value('1000000001\n1000000002')
    run('收到成功',[1,1])
    expect(status).to_contain_text('满员')
    load()
    page.evaluate("box.querySelector('p').textContent='确定选择 1000000003？'")
    run('未匹配',[1,0])
    load()
    page.evaluate("pick.onclick=()=>{calls++;if(confirm('确认选择 1000000002？')){done++;alert('选课成功')}};void 0")
    run('收到成功',[1,1])
    load('1000000002\n1000000002')
    run('重复',[0,0])
    load()
    page.evaluate("document.body.append('验证码')")
    run('验证',[0,0])
    load()
    page.evaluate("target.after(target.cloneNode(true))")
    run('多个',[0,0])
    load()
    page.locator('input').fill('2099-01-01T10:00')
    run('等待启动',[0,0])
    page.locator('#stop').click()
    expect(status).to_contain_text('已停止')
    assert page.evaluate('calls')==0
    load()
    page.locator('input').fill(page.evaluate("new Date(Date.now()-new Date().getTimezoneOffset()*60000+2100).toISOString().slice(0,19)"))
    run('收到成功',[1,1])
    assert not errors,errors
    b.close()
