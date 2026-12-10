import {extract,mergeContacts} from '/extract.mjs';
const $=id=>document.getElementById(id),key='pulse-whatsapp-v1';let mode='web',busy=false,contacts=[],duplicates=0,sourceName='Pasted text',fileType='';
try{const saved=JSON.parse(localStorage.getItem(key)||'{}');contacts=Array.isArray(saved.contacts)?saved.contacts.filter(c=>typeof c.number==='string'&&/^\+[1-9]\d{7,14}$/.test(c.number)&&Array.isArray(c.sources)&&Array.isArray(c.evidence)).map(c=>({...c,kind:['business','personal'].includes(c.kind)?c.kind:'unspecified',link:c.status==='public_whatsapp'?'https://wa.me/'+c.number.slice(1):null})):[];duplicates=Number(saved.duplicates)||0}catch{}
function persist(){try{localStorage.setItem(key,JSON.stringify({contacts,duplicates}))}catch{toast('Browser storage is full. Export your contacts to keep a copy.')}}
function toast(message){$('toast').textContent=message;$('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').style.display='none',3500)}
function status(message,error=false){$('scanStatus').textContent=message;$('scanStatus').classList.toggle('error',error)}
function setMode(next){mode=next;$('webPanel').hidden=next!=='web';$('textPanel').hidden=next!=='text';for(const [id,val]of [['webTab','web'],['textTab','text']]){$(id).classList.toggle('selected',val===next);$(id).setAttribute('aria-selected',val===next)}status('')}
$('webTab').onclick=()=>setMode('web');$('textTab').onclick=()=>setMode('text');
function filtered(){const query=$('search').value.trim().toLowerCase();return contacts.filter(c=>($('statusFilter').value==='all'||c.status===$('statusFilter').value)&&($('kindFilter').value==='all'||c.kind===$('kindFilter').value)&&(!query||c.number.includes(query)||c.sources.some(s=>s.toLowerCase().includes(query))))}
function element(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el}
function render(){
 const visible=filtered();$('confirmedCount').textContent=contacts.filter(c=>c.status==='public_whatsapp').length.toLocaleString();$('totalCount').textContent=contacts.length.toLocaleString();$('duplicateCount').textContent=duplicates.toLocaleString();$('navCount').textContent=contacts.length;$('resultBadge').textContent=contacts.length;$('shownCount').textContent=`${visible.length} of ${contacts.length} contacts`;
 $('emptyState').hidden=contacts.length>0;$('tableWrap').hidden=!contacts.length;
 for(const id of ['copyButton','exportButton'])$(id).disabled=!visible.length;$('clearButton').disabled=!contacts.length||busy;
 $('rows').replaceChildren();
 for(const c of visible){const row=element('tr'),numberCell=element('td');numberCell.append(element('strong',c.number),element('small',c.sources.includes('Sample data')?'Sample contact':'International format'));
 const statusCell=element('td');const explicit=c.status==='public_whatsapp';const chip=element('span',explicit?'✓ Public WhatsApp':'Phone candidate','status-chip'+(explicit?'':' candidate'));chip.title=c.evidence.join('\n');statusCell.append(chip);const evidence=element('details');evidence.style.padding='6px 0 0';evidence.style.border='0';evidence.append(element('summary','View evidence'));for(const text of c.evidence)evidence.append(element('p',text));statusCell.append(evidence);
 const kindCell=element('td'),select=element('select',undefined,'kind-edit');select.setAttribute('aria-label','Label for '+c.number);for(const[k,label]of [['unspecified','Unspecified'],['business','Business'],['personal','Personal']]){const option=element('option',label);option.value=k;select.append(option)}select.value=c.kind;select.onchange=()=>{c.kind=select.value;persist();render()};kindCell.append(select);
 const sourceCell=element('td');for(const source of c.sources){let url;try{url=new URL(source)}catch{}if(url&&['http:','https:'].includes(url.protocol)){const link=element('a',url.hostname.replace(/^www\./,''),'source-link');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.title=source;sourceCell.append(link,element('br'))}else sourceCell.append(element('span',source,'source-link'),element('br'))}
 const actionCell=element('td');actionCell.style.whiteSpace='nowrap';if(explicit){const open=element('a','Open','row-action');open.href='https://wa.me/'+c.number.slice(1);open.target='_blank';open.rel='noopener noreferrer';open.setAttribute('aria-label','Open WhatsApp for '+c.number);actionCell.append(open)}const remove=element('button','×','remove');remove.setAttribute('aria-label','Remove '+c.number);remove.onclick=()=>{contacts=contacts.filter(row=>row.number!==c.number);persist();render()};actionCell.append(remove);row.append(numberCell,statusCell,kindCell,sourceCell,actionCell);$('rows').append(row)}
 if(contacts.length&&!visible.length){const row=element('tr'),cell=element('td','No contacts match these filters.');cell.colSpan=5;cell.style.textAlign='center';cell.style.padding='35px';row.append(cell);$('rows').append(row)}
}
for(const id of ['search','statusFilter','kindFilter'])$(id).addEventListener('input',render);
function addResults(incoming){const merged=mergeContacts(contacts,incoming);contacts=merged.contacts;duplicates+=merged.duplicates;persist();render();return incoming.length-merged.duplicates}
function showReports(reports){$('reportDetails').hidden=!reports.length;$('reports').replaceChildren();for(const report of reports){const text=`${report.url} · ${report.pages} pages checked · ${report.count} contacts`+(report.limited?' · Page/time limit reached':'')+(report.warnings?.length?'\n'+report.warnings.join('\n'):'');const p=element('p',text);p.style.whiteSpace='pre-wrap';$('reports').append(p)}if(reports.some(r=>r.warnings?.length))$('reportDetails').open=true}
function parseCSV(text){const rows=[];let row=[],field='',quote=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){field+='"';i++}else quote=!quote}else if(c===','&&!quote){row.push(field);field=''}else if((c==='\n'||c==='\r')&&!quote){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=''}else field+=c}if(field||row.length){row.push(field);rows.push(row)}return rows}
function fileText(text){if(fileType!=='csv')return text;const rows=parseCSV(text);if(!rows.length)return text;const headers=rows[0].map(h=>h.trim().toLowerCase());const wa=headers.findIndex(h=>/whats\s*app/.test(h)&&!/(status|link|url)/.test(h));const phone=headers.findIndex(h=>/phone|mobile|telephone/.test(h));if(wa<0&&phone<0)return text;return rows.slice(1).map(row=>[wa>=0?'WhatsApp: '+(row[wa]||''):'',phone>=0?'tel:'+(row[phone]||''):'',...row.filter(v=>/wa\.me|whatsapp\.com|whatsapp:\/\//i.test(v))].filter(Boolean).join('\n')).join('\n')}
$('extractButton').onclick=async()=>{
 if(busy)return;const input=mode==='web'?$('urls').value.trim():$('textInput').value.trim();if(!input){status(mode==='web'?'Add at least one website URL.':'Paste text or import a file first.',true);return}
 busy=true;$('extractButton').disabled=true;$('clearButton').disabled=true;$('extractButton').textContent=mode==='web'?'Scanning public pages…':'Extracting numbers…';status(mode==='web'?'Checking public pages and contact links. Larger scans may take a few minutes.':'Reading your input…');
 let incoming=[];
 try{
  const options={country:$('country').value,kind:$('kind').value,includePhones:$('includePhones').checked};
  if(mode==='text'){if(input.length>5000000)throw Error('Use a file or text smaller than 5 MB.');incoming=extract(fileText(input),{...options,source:sourceName});showReports([])}
  else{
   const urls=[...new Set(input.split(/[\n,]+/).map(s=>s.trim()).filter(Boolean))];if(urls.length>10)throw Error('Scan up to 10 website URLs at a time.');
   const reports=[];
   for(let i=0;i<urls.length;i++){
    status(`Scanning website ${i+1} of ${urls.length}… Checking public pages and contact links.`);
    const response=await fetch('/api/scan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...options,urls:[urls[i]]})});let data;
    try{data=await response.json()}catch{throw Error('The scanner is unavailable. Please try again.')}
    if(response.status===401){location.replace('/');return}if(!response.ok)throw Error(data.error||'Scan failed.');incoming.push(...data.contacts);reports.push(...data.reports);showReports(reports);
   }

  }
  const count=addResults(incoming),explicit=incoming.filter(c=>c.status==='public_whatsapp').length;
  status(incoming.length?`Found ${explicit} public WhatsApp number${explicit===1?'':'s'}${incoming.length>explicit?' and '+(incoming.length-explicit)+' phone candidates':''}. Added ${count} new contact${count===1?'':'s'}; merged ${incoming.length-count} duplicates.`:'No matching numbers found. Try another source, select a country for local numbers, or check the scan report.');
 }catch(error){if(incoming.length){const count=addResults(incoming);status(`${error.message} Saved ${count} contacts from completed scans.`,true)}else status(error.message,true)}finally{busy=false;$('extractButton').disabled=false;$('extractButton').innerHTML='Find WhatsApp numbers <span>→</span>';render()}
};
$('fileInput').onchange=async event=>{const file=event.target.files[0];if(!file)return;if(file.size>5000000){toast('Choose a file smaller than 5 MB.');return}try{$('textInput').value=await file.text();sourceName=file.name;fileType=file.name.toLowerCase().endsWith('.csv')?'csv':'';$('fileNote').textContent=file.name+' · '+Math.ceil(file.size/1024)+' KB · ready to extract';status('File loaded. Choose a country if it contains local numbers.')}catch{status('Unable to read this file.',true)}};
$('textInput').addEventListener('input',()=>{sourceName='Pasted text';fileType='';$('fileNote').textContent='Text and file extraction happens on your device.'});
function sample(){setMode('text');$('textInput').value='Sample data — these are format examples, not verified active accounts.\nWhatsApp: +1 202 555 0108\nhttps://wa.me/12025550109\nhttps://api.whatsapp.com/send?phone=12025550108&text=Hello';sourceName='Sample data';fileType='';$('fileNote').textContent='Sample only · Two unique numbers, including a repeated number.';toast('Sample added. Select “Find WhatsApp numbers” to try it.');$('finder').scrollIntoView({behavior:'smooth'})}
$('demoButton').onclick=sample;$('emptyDemo').onclick=sample;
$('clearButton').onclick=()=>{if(confirm('Clear all contacts stored in this browser? Export a copy first if needed.')){contacts=[];duplicates=0;persist();render();showReports([]);status('');toast('Contact list cleared.')}};
$('copyButton').onclick=async()=>{try{await navigator.clipboard.writeText(filtered().map(c=>c.number).join('\n'));toast('Filtered numbers copied.')}catch{toast('Clipboard is unavailable here. Use Export CSV instead.')}};
const csvCell=value=>'"'+String(value??'').replace(/^([=+@\-])/,'\t$1').replace(/"/g,'""')+'"';
$('exportButton').onclick=()=>{const rows=[['Number','Evidence status','Label','WhatsApp link','Sources','Evidence'],...filtered().map(c=>[c.number,c.status==='public_whatsapp'?'Public WhatsApp':'Unverified phone candidate',c.kind,c.link||'',c.sources.join(' | '),c.evidence.join(' | ')])];const blob=new Blob(['\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download='pulse-whatsapp-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Filtered contact list exported.')};
$('helpButton').onclick=()=>$('helpDialog').showModal();$('closeHelp').onclick=()=>$('helpDialog').close();$('helpDialog').onclick=event=>{if(event.target===$('helpDialog')){const r=$('helpDialog').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('helpDialog').close()}};
render();

$('lockButton').onclick=async()=>{try{const response=await fetch('/api/auth/lock',{method:'POST'});if(!response.ok)throw Error();location.replace('/')}catch{toast('Unable to lock. Please try again.')}};
