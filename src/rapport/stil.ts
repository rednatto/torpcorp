export const STIL = `
:root{color-scheme:light dark;--bg:#fbfaf6;--yta:#fff;--text:#22271f;--svag:#5d6558;--linje:#dcdccf;--accent:#1f5c43;--varning:#8a3b12;--varningsyta:#fbeee3}
@media (prefers-color-scheme:dark){:root{--bg:#171a16;--yta:#1f231e;--text:#e8eae2;--svag:#a4ac9d;--linje:#383e35;--accent:#8fcfae;--varning:#f0b48c;--varningsyta:#3a281c}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--text);font:1rem/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
header,main{max-width:80rem;margin:0 auto;padding:0 1rem}
header{padding-top:1.25rem}
h1{font-size:1.5rem;margin:0}h2{font-size:1.35rem;margin:1.5rem 0 .5rem}h3{font-size:1.05rem;margin:1.75rem 0 .5rem}
p{margin:.5rem 0;max-width:46rem}
a{color:var(--accent)}
.svag{color:var(--svag)}
nav{position:sticky;top:0;z-index:1;background:var(--bg);border-bottom:1px solid var(--linje)}
nav ul{display:flex;flex-wrap:wrap;gap:0 1rem;list-style:none;max-width:80rem;margin:0 auto;padding:.25rem 1rem}
nav a{display:block;padding:.55rem 0;text-decoration:none}
nav a:hover{text-decoration:underline}
.sida{padding-bottom:4rem;scroll-margin-top:6rem}
.tal{display:grid;grid-template-columns:repeat(auto-fit,minmax(14rem,1fr));gap:.75rem;margin:1rem 0;padding:0;list-style:none}
.tal li{background:var(--yta);border:1px solid var(--linje);border-radius:.5rem;padding:.75rem 1rem}
.tal strong{display:block;font-size:1.4rem;font-variant-numeric:tabular-nums}
.tabell{overflow-x:auto;margin:.5rem 0}
table{border-collapse:collapse;min-width:min(100%,40rem);background:var(--yta);font-variant-numeric:tabular-nums}
th,td{padding:.45rem .6rem;border-bottom:1px solid var(--linje);text-align:left;vertical-align:top}
th{font-size:.85rem;color:var(--svag);font-weight:600}
td.n,th.n{text-align:right}td.n{white-space:nowrap}
tbody th{font-size:1rem;color:inherit;font-weight:400}
tfoot td,tfoot th{font-weight:600;color:inherit;font-size:1rem;border-top:2px solid var(--linje)}
.varning{background:var(--varningsyta);color:var(--varning);border-radius:.5rem;padding:.6rem 1rem;margin:.75rem 0}
.varning a{color:inherit}
.marke{font-size:.8rem;border:1px solid currentColor;border-radius:.25rem;padding:0 .3rem;color:var(--varning);white-space:nowrap}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.25rem 1rem}dt{color:var(--svag)}dd{margin:0}
@media screen{@supports selector(:has(a)){
.sida{display:none}
.sida:target,.sida:has(:target){display:block}
body:not(:has(.sida:target,.sida :target)) #oversikt{display:block}
}}
@media (max-width:40rem){th,td{padding:.4rem .45rem}.tal strong{font-size:1.25rem}}
@media print{nav,.detalj{display:none}.sida{padding-bottom:1rem}}
`;
