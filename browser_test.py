"""Optional integration check. Run after npm run build with Python Playwright."""
import base64
import io
import json
import os
import tempfile
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright


def verify(root):
    data = json.loads((root / 'index.json').read_text('utf-8'))
    text = ''.join((root / data['mode'] / p['file']).read_bytes().decode('utf-8')
                   for p in data['parts'])
    assert len(text) == data['characters']
    for f in data['figures']:
        part = next(p for p in data['parts'] if p['file'] == f['part'])
        assert f['offset'] == part['start'] + f['part_offset']
        assert text[:f['offset']].endswith(f['before']) and text[f['offset']:].startswith(f['after'])
        assert f['id'] in part['figure_ids']
        assert (root / f['file']).is_file()
        assert '(../' + f['file'] + ')' in (root / part['markdown']).read_text('utf-8')
    return data, text


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    ctx = browser.new_context(offline=True, accept_downloads=True)
    requests, errors = [], []
    ctx.on('request', lambda r: requests.append(r.url[:100]) if r.url.startswith('http') else None)
    app = ctx.new_page()
    app.set_default_timeout(15000)
    app.on('pageerror', lambda e: errors.append(str(e)))
    app.goto(Path(__file__).with_name('PageParcel.html').resolve().as_uri())
    assert app.locator('html').get_attribute('lang') == 'en'
    assert app.locator('#language').inner_text() == '中文'
    feedback = app.locator('#feedback')
    feedback_url = feedback.get_attribute('href')
    assert feedback_url.startswith('https://') and feedback.inner_text().strip() == 'Feedback'
    assert feedback.get_attribute('target') == '_blank'
    assert {'noopener', 'noreferrer'} <= set(feedback.get_attribute('rel').split())
    assert app.locator('#start').inner_text().strip() == 'Split and download ZIP'
    app.click('#language')
    assert app.locator('html').get_attribute('lang') == 'zh-Hans'
    assert feedback.inner_text().strip() == '反馈'
    assert app.locator('#start').inner_text().strip() == '切分并下载 ZIP'
    app.click('#language')

    def run(name):
        with app.expect_download() as dl:
            app.click('#start')
        path = Path(tmp) / name
        with zipfile.ZipFile(io.BytesIO(dl.value.path().read_bytes())) as z:
            assert z.testzip() is None
            z.extractall(path)
        return sorted(path.iterdir())

    png, icon = app.evaluate("""() => [230,16].map(n=>{
      const c=document.createElement('canvas');c.width=n;c.height=n;
      const g=c.getContext('2d');g.fillStyle='#24684c';g.fillRect(0,0,n,n);
      return c.toDataURL();
    })""")
    source = ("""<!doctype html><html><!-- Page saved with SingleFile
 url: https://reader.invalid/story?secret=TEST_ONLY#where
 saved date: Tue
--><head><title>Test &lt;/title&gt;&lt;script&gt;1&lt;/script&gt;</title>
<style>:root{--sf-img-42: url('%s')} .b{background-image:var(--sf-img-42)}</style>
<script>window.injected=1</script></head>
<body><nav>DROP_NAV</nav><article><h1>云 🌙</h1>开头
<figure><img src="%s" onload="window.injected=1" alt="绿"><figcaption>色卡 1</figcaption></figure>
<p>%s</p><h2>回看</h2><img style="content:var(--sf-img-42)!important">
<div class="b"></div><img src="%s">
<img src="https://reader.invalid/never.png" alt="只有外链">
<iframe src="https://reader.invalid/frame"></iframe>
<img src="data:image/png;base64,broken"><p>结束</p></article></body></html>"""
              % (png, png, "分卷测试。🙂" * 182, icon))
    pdf = app.evaluate("""async pic=>{
      await pdfLib();
      const d=await PDFLib.PDFDocument.create(),im=await d.embedPng(pic);
      for(let i=1;i<=2;i++){
        const p=d.addPage([300,300]);
        p.drawText('Body paragraph on page '+i,{x:5,y:255,size:12});
        p.drawImage(im,{x:5,y:5,width:180,height:180});
      }
      return await d.saveAsBase64();
    }""", png)
    app.set_input_files('#files', [
        dict(name='article.html', mimeType='text/html', buffer=source.encode()),
        dict(name='only.htm', mimeType='text/html', buffer=('<img src="'+png+'">').encode()),
        dict(name='pic.pdf', mimeType='application/pdf', buffer=base64.b64decode(pdf)),
    ])
    app.select_option('#limit', '0')
    app.fill('#custom', '1')
    app.click('#language')
    assert app.locator('#queue .row').count() == 3 and app.input_value('#custom') == '1'
    app.click('#language')
    article, image_only, pages = run('mixed')
    download_url = app.get_attribute('#again', 'href')
    assert 'Jump to an image in context' in (article/'READ.html').read_text('utf-8')
    app.click('#language')
    assert app.get_attribute('#again', 'href') == download_url
    assert feedback.get_attribute('href') == feedback_url
    assert '已打包' in app.inner_text('#status')
    assert app.locator('.show-book').first.inner_text() == '查看图文'
    app.click('#language')
    assert app.locator('.show-book').first.inner_text() == 'Preview'
    data, text = verify(article)
    assert 'source_url' not in data and data['source_kind'] == 'SingleFile'
    assert 'DROP_NAV' not in text and 'injected' not in text and text.endswith('结束')
    assert len(data['parts']) >= 3
    assert len(data['images']) == 1 and len(data['figures']) == 3
    assert (article / data['images'][0]['file']).read_bytes() == base64.b64decode(png.split(',')[1])
    assert data['figures'][0]['caption'] == '色卡 1' and data['figures'][1]['section'] == '回看'
    assert data['filtered_images'] == 1
    assert [m['reason'] for m in data['missing_images']] == ['not_embedded','unsupported_format']
    assert verify(image_only)[0]['figures'][0]['offset'] == 0
    pdf_data, _ = verify(pages)
    assert len(pdf_data['images']) == 1
    assert [f['page'] for f in pdf_data['figures']] == [1,2]
    assert [f['offset'] for f in pdf_data['figures']] == pdf_data['page_start_offsets']
    app.locator('.show-book').first.click()
    assert app.locator('.reference').count() == 5 and not app.evaluate('window.injected')
    app.click('#close')
    app.check('#source')
    app.uncheck('#clean')
    app.select_option('#minEdge','0')
    article = run('options')[0]
    data, text = verify(article)
    assert 'DROP_NAV' in text and len(data['images']) == 2
    assert data['source_url'] == 'https://reader.invalid/story'
    app.locator('.toggle span').nth(1).click()
    plain = run('plain')
    assert len(plain) == 2 and not (plain[0] / 'IMAGES').exists()
    assert 'Failed: 1' in app.locator('#status').inner_text()
    app.click('#language')
    assert '1 份失败' in app.locator('#status').inner_text()
    app.click('#clear')
    app.locator('.toggle span').first.click()
    app.click('#webdemo')
    cn = run('chinese')[0]
    assert '按图片跳到原文' in (cn/'READ.html').read_text('utf-8')
    assert len(verify(cn)[0]['figures']) == 3
    app.goto((article / 'READ.html').as_uri())
    assert app.locator('script,iframe,object').count() == 0
    app.locator('nav a').nth(1).click()
    assert app.url.endswith('#fig0002')
    app.wait_for_function("Array.from(document.images).every(el=>el.naturalWidth>0)")
    assert not app.evaluate('window.injected') and not requests and not errors, (requests, errors)
    browser.close()
    print('OK: offline HTML and PDF conversion, reader, anchors, missing images, inert input, mixed ZIP.')
