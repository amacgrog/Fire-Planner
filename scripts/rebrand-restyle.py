# TEMPORARY: the restyle as a script, run once from the repo root on an unstyled tree, so it can be replayed on a newer main (delete before merging).
import re,glob
P='src/shared/styles/styles.css'
L=open(P,encoding='utf8').read().split('\n')
css='\n'.join(L[2:])
def r(a,b,n=None):
    global css
    c=css.count(a); assert c and (n is None or c==n),(a,c)
    css=css.replace(a,b)
# fills with white text -> button colours (ink on light, pad yellow on dark)
def btn(m):
    b=m[0]
    return b.replace('background:var(--blue)','background:var(--btn)').replace('color:#fff','color:var(--btn-fg)')
css=re.sub(r'\{[^{}]*background:var\(--blue\)[^{}]*color:#fff[^{}]*\}',btn,css)
r('box-shadow:0 5px 20px rgba(0,0,0,.16)','border-bottom:2px solid var(--topbar-rule)',1)
r('.topbar{background:var(--topbar-fg);color:white','.topbar{background:var(--topbar-bg);color:var(--topbar-ink)',1)
css=re.sub(r'\.mark\{[^}]*\}','.mark{width:38px;height:38px;flex:none;color:var(--topbar-ink)}.mark svg{display:block;width:100%;height:100%}',css,1)
r('.brand h1{font-size:1.08rem;margin:0;letter-spacing:-.02em}','.brand h1{font-family:var(--slab);font-weight:800;font-size:1.3rem;line-height:1.15;margin:0;letter-spacing:-.01em}.brand-ver{font-family:var(--sans);opacity:.65;font-weight:500;font-size:.72rem;letter-spacing:0}',1)
r('.brand small{display:block;color:#aeb9c8','.brand small{display:block;color:var(--topbar-ink)',1)
r('.view-toggle{background:#1b2939;border:1px solid #33445a;padding:4px','.view-toggle{background:transparent;border:1px solid var(--topbar-line);padding:4px')
r('.view-toggle button{color:#aeb9c8','.view-toggle button{color:var(--topbar-ink)')
r('background:white;color:var(--topbar-fg)','background:var(--btn);color:var(--btn-fg)')
r('.theme-toggle{background:#1b2939;border:1px solid #33445a;color:#aeb9c8;border-radius:999px;padding:7px 13px;font-weight:700;font-size:.82rem}','.theme-toggle{background:transparent;border:1px solid var(--topbar-line);color:var(--topbar-ink);border-radius:3px;padding:7px 10px;font-weight:600;font-size:.78rem}')
r('background:#223247','background:var(--topbar-hover)')
r('.cta-btn{background:#2563eb;border:0;color:#fff','.cta-btn{background:var(--btn);border:0;color:var(--btn-fg)')
r(';box-shadow:0 1px 3px rgba(0,0,0,.3)','')
r('.cta-btn:hover{background:#3b74f0}','.cta-btn:hover{background:var(--btn-hover)}')
r('border:1px solid #405169;background:transparent;color:#dce5ef','border:1px solid var(--topbar-line);background:transparent;color:var(--topbar-ink)')
css=css.replace('#405169','var(--topbar-line)').replace('#dce5ef','var(--topbar-ink)')
r('.save-status{color:#aeb9c8','.save-status{color:var(--topbar-ink)')
r('background:#3a2a0f;border-bottom:1px solid #6b4e1a;color:#f3d38a','background:#1e201b;border-bottom:0;color:#f4f1e2')
r('color:#f3d38a','color:#f4f1e2'); r('font-size:.72rem;opacity:.85}.top-disc','font-size:.72rem}.top-disc')
r('--rail-bg:#1e293b;--rail-idle:#94a3b8;--rail-hover:#cbd5e1;--rail-open:#ffffff;--rail-open-bg:rgba(255,255,255,.12)','--rail-bg:#ffffff;--rail-idle:#565b50;--rail-hover:#1e201b;--rail-open:#1e201b;--rail-open-bg:#f9d949;border-right:1px solid var(--line)')
r('--rail-bg:#0a1018;--rail-idle:#74839a;--rail-hover:#9aa8bb;--rail-open:#5b8def;--rail-open-bg:rgba(91,141,239,.14)','--rail-bg:#20211c;--rail-idle:#a3a596;--rail-hover:#edebdf;--rail-open:#1e201b;--rail-open-bg:#e8c53a')
r('Dark in both themes. A click','Card-coloured, the open item on pad yellow. A click'); r('a dark column of section icons','a column of section icons')
css=css.replace('rgba(37,99,235,','rgba(36,80,164,')
r('#wizardOverlay{','#wizardOverlay{') if '#wizardOverlay{' in css else 0
css=css.replace('rgba(11,19,32,.55)','rgba(30,32,27,.6)').replace('rgba(15,23,42,.94)','#1e201b').replace('rgba(15,23,42,','rgba(30,32,27,')
css=re.sub(r'box-shadow:0 2px 7px rgba\(30,32,27,\.1[15]\)','box-shadow:none',css)
css=css.replace('.swatch.plan{background:#2563eb}','.swatch.plan{background:#2450a4}').replace('#0e9f9a','#2b7a50').replace('#d97706','#c2622b')
css=css.replace('#1c2734','#1e201b').replace('#f3f6fa','#f4f1e2').replace('background:#3b6fe0;color:#fff','background:#f9d949;color:#1e201b').replace('#4c7ceb','#ffe678').replace('#c9d3e0','#cfcdbd').replace('#cbd5e1','#cfcdbd').replace('#e2e8f0','#edebdf')
# segmented controls: the chosen one is filled, no floating pill
css=re.sub(r'(\.(?:choice|chart-view-toggle) button\.active\{)[^}]*\}',r'\1background:var(--btn);color:var(--btn-fg)}',css)
# square everything
css=re.sub(r'border-radius:([^;}]+)',lambda m:m[0] if '50%' in m[1] or m[1] in('0','2px','3px') else 'border-radius:'+' '.join('0' if x=='0' else '3px' for x in m[1].split()),css)
# flat cards, no left stripes
r('.panel,.result-card{background:var(--card);border:1px solid var(--line);border-radius:3px;box-shadow:var(--shadow)}','.panel,.result-card{background:var(--card);border:1px solid var(--line);border-radius:3px}')
css=re.sub(r'border-left:3px solid var\(--(\w+)\)',r'border:1px solid var(--\1)',css).replace('border-left-color','border-color')
# labels in sentence case
def lab(m):
    b=m[0]
    if 'white-space:normal' in b and 'pr-' in b: return b
    b=re.sub(r'text-transform:uppercase;?','',b); b=re.sub(r'letter-spacing:\.\d+em;?','',b)
    return re.sub(r'font-size:\.(\d+)rem',lambda k:'font-size:.%02drem'%min(88,int(k[1].ljust(2,'0'))+6),b)
css=re.sub(r'\{[^{}]*text-transform:uppercase[^{}]*\}',lab,css)
css=css.replace('letter-spacing:.08em','letter-spacing:0')
css=css.replace('font-weight:900','font-weight:800').replace('font-weight:800','font-weight:700').replace('.brand h1{font-family:var(--slab);font-weight:700','.brand h1{font-family:var(--slab);font-weight:800')
r('Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif','var(--sans)',1)
r('font-family:Inter,ui-sans-serif,system-ui,sans-serif','font-family:var(--sans)',1)
r('.metric strong{display:block;color:var(--ink2);','.metric strong{display:block;font-family:var(--slab);font-weight:700;color:var(--ink2);'); r('margin:7px 0 4px;letter-spacing:-.04em','margin:7px 0 4px;letter-spacing:-.02em')
head='''    /* The two typefaces (SIL Open Font License, texts beside the files): scripts/build.js inlines each url(fonts/...) as a data: URI. */
    @font-face{font-family:"Libre Franklin";src:url(fonts/libre-franklin.woff2) format("woff2");font-weight:100 900;font-style:normal}
    @font-face{font-family:"Besley";src:url(fonts/besley.woff2) format("woff2");font-weight:400 900;font-style:normal}
    /* The palette: a yellow legal pad (the top bar), black ink (--btn: solid buttons, chosen options), ballpoint blue (--blue: links, the
       plan's line), and green / orange / red for a result's status only. */
    :root{--sans:"Libre Franklin","Franklin Gothic Medium",Arial,sans-serif;--slab:"Besley",Rockwell,Georgia,serif;--ink:#1e201b;--ink2:#1e201b;--muted:#565b50;--hint:#5d6257;--paper:#edeee6;--card:#fff;--line:#c9ccbe;--blue:#2450a4;--cyan:#2b7a50;--amber:#c2622b;--red:#bf2f36;--green:#23754a;--shadow:0 3px 10px rgba(30,32,27,.22);--field-bg:#fff;--field-border:#a9ad9d;--surface:#f3f4ed;--surface-border:#c9ccbe;--surface-hover:#fdf3bd;--th-bg:#f3f4ed;--row-line:#d5e0ea;--callout-bg:#fff;--group-line:#dcdfd2;--chip-bg:#fdf3bd;--chip-color:#1e201b;--amber-text:#94430f;--btn:#1e201b;--btn-fg:#fff;--btn-hover:#3d4037;--topbar-bg:#f9d949;--topbar-ink:#1e201b;--topbar-line:#1e201b;--topbar-hover:#ffe985;--topbar-rule:#1e201b}
    :root[data-theme="dark"]{--ink:#edebdf;--ink2:#f4f1e2;--muted:#b0b1a2;--hint:#a3a596;--paper:#171814;--card:#20211c;--line:#3d3f35;--blue:#9dbbf0;--cyan:#6fc596;--amber:#ea9a63;--red:#f08a86;--green:#74cc9a;--shadow:0 3px 12px rgba(0,0,0,.5);--field-bg:#171814;--field-border:#5a5c4f;--surface:#2a2b25;--surface-border:#4a4c41;--surface-hover:#3a3a2a;--th-bg:#2a2b25;--row-line:#33352c;--callout-bg:#20211c;--group-line:#33352c;--chip-bg:#3a3a2a;--chip-color:#f4f1e2;--amber-text:#ea9a63;--btn:#e8c53a;--btn-fg:#1e201b;--btn-hover:#f6da66;--topbar-bg:#20211c;--topbar-ink:#f0d256;--topbar-line:#6b673f;--topbar-hover:#33342b;--topbar-rule:#e8c53a}'''
# section titles in the slab
css+='''    /* Headings in the slab. */
    .panel-title h2,.result-head h2,#wizardModal h2,#goalsDialog h2,#printReport h1,#printReport h2{font-family:var(--slab);font-weight:700}
    .panel-title h2,.result-head h2{font-size:1.1rem}
'''
open(P,'w',encoding='utf8').write(head+'\n'+css)
def sub(f,*prs):
    s=open(f,encoding='utf8').read()
    for a,b in prs:
        assert a in s,(f,a); s=s.replace(a,b)
    open(f,'w',encoding='utf8').write(s)
for f in glob.glob('src/**/*.js',recursive=True):
    s=o=open(f,encoding='utf8').read()
    if '/charts/' in f or 'scenario' in f: s=s.replace('Inter,system-ui','"Libre Franklin",Arial,sans-serif')
    if '/ui/' in f: s=s.replace('rgba(15,23,42,.94)','#1e201b').replace('rgba(15,23,42,','rgba(30,32,27,').replace('#2563eb','#2450a4').replace('#0e9f9a','#2b7a50').replace('#d97706','#c2622b').replace('#dc4c64','#bf2f36').replace('#edf1f5','var(--group-line)').replace('#334155','#565b50').replace('border-radius:8px','border-radius:3px')
    if s!=o: open(f,'w',encoding='utf8').write(s)
sub('src/shared/core/analysis/scenario-helpers.js',("'#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0e9f9a'","'#2450a4', '#bf2f36', '#2b7a50', '#c2622b', '#6d4696', '#1c7f8c'"))
sub('src/shared/partials/marketScenarioCard.html',('#dc4c64','#bf2f36'))
sub('src/shared/ui/charts/chart-colors.js',("'#93a3b8' : '#718096'","'#b0b1a2' : '#565b50'"),("'#2b3a4d' : '#e2e8f0'","'#33352c' : '#d5e0ea'"),("'#e6ecf3' : '#0b1320'","'#edebdf' : '#1e201b'"),("'#16202c'","'#20211c'"),("'#4a5b70' : '#b8c2cf'","'#5a5c4f' : '#a9ad9d'"))
sub('src/shared/ui/charts/retirement-markers.js',("'#cbd5e1' : '#475569'","'#d8d6c6' : '#1e201b'"),("'#4cc3da' : '#0e7490'","'#f08a86' : '#bf2f36'"))
sub('src/shared/ui/layout/theme.js',("'☀️ Light' : '🌙 Dark'","'Light' : 'Dark'"))
clock=lambda ink,face:f'<circle cx="32" cy="32" r="27" fill="{face}" stroke="{ink}" stroke-width="6"/><path d="M32 11v5M53 32h-5M32 53v-5M11 32h5" stroke="{ink}" stroke-width="3"/><path d="M32 15v17l8.5 14.7" fill="none" stroke="{ink}" stroke-width="6" stroke-linejoin="round"/>'
fav="data:image/svg+xml,"+("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>"+clock('#1e201b','#f9d949').replace('"',"'")+"</svg>").replace('<','%3C').replace('>','%3E').replace('#','%23')
mark='<div class="mark" aria-hidden="true"><svg viewBox="0 0 64 64">'+clock('currentColor','none')+'</svg></div>'
for c,v0,v1 in(('us','V274','V275'),('canada','V134','V135')):
    f=f'src/{c}/index.html'; s=open(f,encoding='utf8').read()
    s=re.sub(r'href="data:image/svg\+xml,[^"]*"','href="'+fav+'"',s,1)
    s=s.replace('<div class="mark">F</div>',mark).replace('FIRE Planner','Quitting Time').replace('Runs entirely offline — nothing leaves this device.','Works offline. Your numbers stay on this device.').replace('✨ Get started','Get started').replace('🌙 Dark','Dark')
    s,n=re.subn(r'<span style="opacity[^"]*">'+v0,'<span class="brand-ver">'+v1,s); assert n==1
    open(f,'w',encoding='utf8').write(s)
    sub(f'src/{c}/ui/plans/print-report.js',('FIRE Planner — Report','Quitting Time: plan report'))
    sub(f'src/{c}/ui/plans/csv-columns.js',('fire-planner-','quitting-time-'))
sub('src/shared/ui/plans/scenario-export.js',('fire-planner-','quitting-time-'))
sub('test_export_report.js',('fire-planner-','quitting-time-'))
open('/tmp/fav','w').write(fav); open('/tmp/clock','w').write(clock('#1e201b','#fff'))
b='scripts/build.js'
sub(b,("// A classic (non-module)","""// Inlines every url(<...>fonts/<name>.woff2) of a stylesheet or page as a data: URI: the built files load nothing.
const inlineFonts = (text) =>
  text.replace(/url\\((?:[\\w./-]*\\/)?fonts\\/([\\w-]+\\.woff2)\\)/g, (_, name) =>
    `url(data:font/woff2;base64,${fs.readFileSync(path.join(root, 'src', 'shared', 'styles', 'fonts', name)).toString('base64')})`);

// A classic (non-module)"""),("const css = read(path.join(root, 'src', 'shared', 'styles', 'styles.css'));","const css = inlineFonts(read(path.join(root, 'src', 'shared', 'styles', 'styles.css')));"),("fs.copyFileSync(path.join(root, 'index.html'), path.join(outDir, 'index.html'));","fs.writeFileSync(path.join(outDir, 'index.html'), inlineFonts(read(path.join(root, 'index.html'))));"))
