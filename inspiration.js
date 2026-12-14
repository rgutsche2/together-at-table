/* Together at Table 1.2 — private inspirations */
'use strict';
let inspirationRows=[],privatePhotos={},inspirationError='',inspirationReady=false,ocrRunning=false;
function clearInspiration(){inspirationRows=[];privatePhotos={};inspirationError='';inspirationReady=false}

function privatePhoto(path){return privatePhotos[path]||''}

async function loadInspiration(g){
  let rows=[],error='',ready=false,images={};
  try{
    rows=await result(db.from('tat_inspirations').select('*').eq('household_id',house.id).order('created_at',{ascending:false}).limit(150));ready=true;
  }catch(e){error=e.message||String(e)}
  const paths=[...new Set([...rows.filter(x=>!x.archived).map(x=>x.photo_path),...recipes.map(r=>String(r.image_path||'').startsWith('tat-private:')?r.image_path.slice(12):null)].filter(Boolean))];
  if(paths.length){
    try{
      const data=await result(db.storage.from('tat-inspiration').createSignedUrls(paths,3600));
      for(const x of data||[])if(x.path&&x.signedUrl&&!x.error)images[x.path]=x.signedUrl;
    }catch(e){console.warn('Fotos konnten nicht geladen werden',e.message)}
  }
  if(g!==generation)return;
  inspirationRows=rows;privatePhotos=images;inspirationReady=ready;inspirationError=error;
}

function inspirationPanel(){
  if(!inspirationReady)return `<section class="panel import-box"><h2>Unsere Kochideen</h2><p>Für Foto-Uploads und die gemeinsame Wunschliste muss einmalig das Datenbankupdate 05 in Supabase ausgeführt werden.</p><details><summary>Technische Information</summary><small>${esc(inspirationError||'Noch nicht geladen')}</small></details><p><a href="https://github.com/rgutsche2/together-at-table/blob/main/05_together_at_table_inspiration.sql" target="_blank" rel="noopener noreferrer">SQL-Update öffnen</a></p></section>`;
  const rows=inspirationRows.filter(x=>!x.archived&&!x.recipe_id);
  return `<section class="panel inspiration-panel"><div class="row wrap"><div><p class="eyebrow">Das wollen wir mal essen</p><h2>Unsere Kochideen (${rows.length})</h2></div>${btn('importrecipe','+ Inspiration','','')}</div><p class="muted">Foto, Screenshot oder Link speichern. Zutaten und Kochanleitung könnt ihr später ergänzen.</p>${rows.length?`<div class="idea-grid">${rows.map(inspirationCard).join('')}</div>`:'<p class="note-box">Noch keine Ideen gespeichert. Fügt einfach ein Foto eines Gerichts hinzu, das ihr gerne ausprobieren wollt.</p>'}${inspirationRows.some(x=>x.archived)?`<details><summary>Archivierte Ideen</summary>${inspirationRows.filter(x=>x.archived&&!x.recipe_id).map(x=>`<div class="row item"><span>${esc(x.title)}</span>${btn('ideaRestore','Wiederherstellen',idAttr(x.id))}${btn('ideaDelete','Löschen',idAttr(x.id),'danger')}</div>`).join('')}</details>`:''}</section>`;
}

function hasIdeaDraft(x){return Boolean(x?.ingredients?.trim()&&x?.instructions?.trim()&&x?.title?.trim())}

function inspirationCard(x){
 const img=privatePhoto(x.photo_path),ready=hasIdeaDraft(x);
 return `<article class="idea-card compact-idea"><button type="button" class="idea-open" data-action="ideaPreview" ${idAttr(x.id)} aria-label="${esc(x.title)} ansehen">${img?`<img class="idea-thumb" src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:'<span class="idea-thumb idea-no-photo" aria-hidden="true">▤</span>'}<span class="idea-card-text"><small>${esc(nameOf(x.author_id))} · ${ready?'Entwurf bereit':'Kochidee'}</small><strong>${esc(x.title)}</strong>${ready?`<small>${esc(CATS[x.category]||x.category)} · ${x.minutes==null?'':fmt(x.minutes)+' Min. · '}${fmt(x.portions)} Portionen</small>`:''}</span><span class="idea-arrow" aria-hidden="true">›</span></button><div class="idea-compact-actions">${ready?btn('ideaPreview','Rezept ansehen',idAttr(x.id),''):x.photo_path?btn('ideaAI','KI-Rezept vorschlagen',idAttr(x.id),''):btn('ideaPreview','Idee ansehen',idAttr(x.id),'')}${btn('ideaPreview','Details',idAttr(x.id))}</div></article>`;
}

function showIdeaPreview(id){
 const x=inspirationRows.find(v=>v.id===id);if(!x)return;
 if(x.recipe_id&&rec(x.recipe_id)){recipeId=x.recipe_id;portion=Number(rec(recipeId).portions||2);tab='recipes';$('#modal')?.close();render();window.scrollTo(0,0);return}
 const ready=hasIdeaDraft(x),img=privatePhoto(x.photo_path);
 let rows=[],invalid=false;
 if(ready)try{rows=parseIngredients(x.ingredients)}catch{invalid=true}
 const steps=String(x.instructions||'').split('\n').map(v=>v.trim()).filter(Boolean);
 dialog(ready?'Rezeptvorschlag':'Kochidee',`<div class="idea-preview-detail">${img?`<img class="idea-detail-thumb" src="${esc(img)}" alt="${esc(x.title)}" referrerpolicy="no-referrer">`:''}<div><p class="eyebrow">${esc(nameOf(x.author_id))} · ${ready?'Entwurf':'Noch kein Rezept'}</p><h2>${esc(x.title)}</h2>${ready?`<p>${esc(CATS[x.category]||x.category)} · ${fmt(x.portions)} Portionen${x.minutes==null?'':' · '+fmt(x.minutes)+' Min.'}</p>`:''}</div></div>${ready?`<p class="note-box">Bitte Zutaten und Mengen prüfen. Nach dem Akzeptieren wird das Rezept direkt in eurem Kochbuch geöffnet.</p>${btn('ideaAccept','Rezept akzeptieren',idAttr(x.id),'full')}`:''}${ready?`<h3 class="spacer-top">Zutaten</h3>${invalid?'<p class="error">Bitte Zutatenformat unter Bearbeiten korrigieren.</p>':rows.map(z=>`<div class="row item idea-ingredient"><span>${esc(z.name)}</span><b>${z.amount==null?'nach Bedarf':fmt(z.amount)} ${esc(z.unit||'')}</b></div>`).join('')}<h3 class="spacer-top">Zubereitung</h3><ol>${steps.map(v=>`<li>${esc(v)}</li>`).join('')}</ol>`:''}${x.note?`<details class="idea-note-detail"><summary>Notiz und Hinweise zur Erkennung</summary><p class="idea-note">${esc(x.note)}</p></details>`:''}${safeWebUrl(x.source_url)?`<p><a href="${esc(safeWebUrl(x.source_url))}" target="_blank" rel="noopener noreferrer">Originalquelle öffnen</a></p>`:''}<div class="idea-actions spacer-top">${ready?btn('ideaAccept','Rezept akzeptieren',idAttr(x.id),''):x.photo_path?btn('ideaAI','KI-Rezept vorschlagen',idAttr(x.id),''):''}${btn('ideaEdit','Bearbeiten',idAttr(x.id))}${!ready?btn('ideaConvert','Rezept manuell erstellen',idAttr(x.id)):''}${ready&&x.photo_path?btn('ideaAI','Neu analysieren',idAttr(x.id)):''}${btn('ideaShare','Im Chat teilen',idAttr(x.id))}${btn('ideaArchive','Archivieren',idAttr(x.id))}${btn('ideaDelete','Löschen',idAttr(x.id),'danger')}</div>`);
}

async function acceptIdea(x){
 if(!hasIdeaDraft(x)){notify('Bitte zuerst einen vollständigen Entwurf erstellen.',true);return}
 await actionWork(async()=>{
  const ing=parseIngredients(x.ingredients),steps=x.instructions.split('\n').map(v=>v.trim()).filter(Boolean);
  if(!ing.length||!steps.length)throw Error('Zutaten und Zubereitung fehlen.');
  const portions=Number(x.portions);if(!Number.isFinite(portions)||portions<=0)throw Error('Bitte Portionen prüfen.');
  const data={title:x.title.trim(),category:x.category,portions,minutes:x.minutes??null,instructions:steps,source_note:'Kochidee von '+nameOf(x.author_id)+(x.note?' · Hinweise zum Entwurf vorhanden':''),source_url:safeWebUrl(x.source_url)||null,image_path:null,kcal_per_portion:null,protein_g:null,carbs_g:null,fat_g:null};
  const id=await result(db.rpc('tat_convert_inspiration',{p_idea:x.id,p_recipe:data,p_ingredients:ing}));
  recipeId=id;tab='recipes';recipeFilter='';recipeSearch='';portion=portions;$('#modal')?.close();
  await load();if(rec(id))portion=Number(rec(id).portions||portions);render();window.scrollTo(0,0);
 },{reload:false,message:'Rezept ins gemeinsame Kochbuch übernommen.'})
}
function openInspiration(id){
  if(!inspirationReady){notify('Bitte zuerst SQL-Update 05 in Supabase ausführen und die App aktualisieren.',true);return}
  const x=inspirationRows.find(v=>v.id===id)||null;
  const old=privatePhoto(x?.photo_path);
  dialog(x?'Kochidee bearbeiten':'Neue Kochidee',`<form id="inspirationForm" data-id="${esc(x?.id||'')}">
  <p>Speichert, was euch schmeckt – auch ohne fertiges Rezept.</p>
  <label>Was möchtest du hinzufügen?<select name="kind">${options({photo:'Foto von einem Gericht',screenshot:'Rezept-Screenshot',link:'Rezeptlink'},x?.kind||'photo')}</select></label>
  ${x?old?`<img class="idea-preview" src="${esc(old)}" alt="Gespeichertes Foto" referrerpolicy="no-referrer">`:'':`<label>Foto oder Screenshot auswählen<input type="file" name="photo" id="ideaPhoto" accept="image/*"></label><img id="ideaPreview" class="idea-preview" alt="Vorschau" hidden><div class="idea-actions">${btn('ideaOCR','Text aus Screenshot lesen')}<small id="ocrStatus" role="status" aria-live="polite"></small></div><small>Texterkennung läuft im Browser und benötigt Internet zum Laden der Sprachmodelle. Sie erkennt keinen Inhalt eines reinen Essensfotos.</small>`}
  <label>Rezeptname (optional)<input name="title" maxlength="200" value="${esc(x?.title||'')}" placeholder="z. B. Bunte Bowl"></label>
  <label>Notiz / Wunsch<textarea name="note" maxlength="4000" placeholder="Das würde ich gerne mal essen!">${esc(x?.note||'')}</textarea></label>
  <label>Original-Link (optional)<input name="source_url" type="url" maxlength="1500" value="${esc(x?.source_url||'')}" placeholder="https://..."></label>
  <details id="ideaDraft" ${x?.ingredients||x?.raw_text?'open':''}><summary>Rezeptentwurf ergänzen (optional)</summary>
  <div class="idea-draft">
  <label>Erkannter oder kopierter Rezepttext<textarea name="raw_text" maxlength="20000" rows="5" placeholder="Hier erscheint der Screenshot-Text.">${esc(x?.raw_text||'')}</textarea></label>
  <div class="idea-actions">${btn('ideaParse','Text in Entwurf übernehmen')}${btn('ideaBowl','Rote-Bete-Bowl als Vorlage')}</div>
  <small>Vorlage und Texterkennung sind Vorschläge, keine verifizierten Angaben. Bitte Mengen und Zutaten prüfen.</small>
  <label>Kategorie<select name="category">${options(CATS,x?.category||'vegetarian')}</select></label>
  <div class="formgrid"><label>Portionen<input name="portions" type="number" min="0.25" step="0.25" value="${esc(x?.portions||2)}" required></label><label>Minuten (optional)<input name="minutes" type="number" min="0" step="1" value="${esc(x?.minutes??'')}"></label></div>
  <label>Zutaten (Name | Menge | Einheit)<textarea name="ingredients" maxlength="16000" rows="5" placeholder="Reis | 150 | g">${esc(x?.ingredients||'')}</textarea></label>
  <label>Zubereitung (ein Schritt pro Zeile)<textarea name="instructions" maxlength="16000" rows="5">${esc(x?.instructions||'')}</textarea></label>
  </div></details><button>${x?'Änderungen speichern':'Kochidee speichern'}</button>
  <small>Die Idee und das Foto sind nur für angemeldete Mitglieder eures Haushalts zugänglich. Das Foto wird komprimiert gespeichert.</small></form>`);
  const d=$('#modal'),file=d.querySelector('#ideaPhoto'),preview=d.querySelector('#ideaPreview');
  let url='';
  if(file)file.addEventListener('change',()=>{if(url)URL.revokeObjectURL(url);url='';preview.hidden=true;if(file.files[0]){url=URL.createObjectURL(file.files[0]);preview.src=url;preview.hidden=false}});
  d.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url)},{once:true});
}

function ideaData(v){
  const source=String(v.source_url||'').trim();
  if(source&&!safeWebUrl(source))throw Error('Bitte einen gültigen HTTPS-Link eingeben.');
  return {title:String(v.title||'').trim()||'Neue Essensidee',kind:v.kind,note:String(v.note||'').trim(),source_url:source||null,raw_text:String(v.raw_text||'').trim(),category:v.category,portions:Number(v.portions),minutes:optNum(v.minutes),ingredients:String(v.ingredients||'').trim(),instructions:String(v.instructions||'').trim()};
}

async function ideaJpeg(file){
  if(!file||!file.size)throw Error('Bitte ein Bild auswählen.');
  if(file.size>35*1024*1024)throw Error('Das Originalbild ist zu groß (maximal 35 MB).');
  const url=URL.createObjectURL(file);
  try{
    const im=new Image();
    await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('Dieses Fotoformat kann der Browser nicht öffnen. Bitte als JPG, PNG oder Screenshot auswählen.'));im.src=url});
    const scale=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
    if(!blob||blob.size>5*1024*1024)throw Error('Foto konnte nicht ausreichend komprimiert werden.');
    return blob;
  }finally{URL.revokeObjectURL(url)}
}

async function saveInspiration(f,v){
  if(!inspirationReady)throw Error('SQL-Update 05 fehlt.');
  const id=f.dataset.id, data=ideaData(v);
  if(id){
    await result(db.from('tat_inspirations').update(data).eq('id',id).eq('household_id',house.id).is('recipe_id',null).select('id').single());
  }else{
    const file=f.elements.photo?.files[0];
    if(!file&&!data.source_url&&!data.note&&data.title==='Neue Essensidee'&&!data.raw_text&&!data.ingredients)throw Error('Bitte ein Foto, einen Link oder eine Idee eingeben.');
    let path=null;
    if(file){const blob=await ideaJpeg(file);path=house.id+'/'+user.id+'/'+crypto.randomUUID()+'.jpg';await result(db.storage.from('tat-inspiration').upload(path,blob,{contentType:'image/jpeg',cacheControl:'300',upsert:false}))}
    try{await result(db.from('tat_inspirations').insert({...data,household_id:house.id,author_id:user.id,photo_path:path}).select('id').single())}
    catch(e){if(path)try{await db.storage.from('tat-inspiration').remove([path])}catch{}throw e}
  }
  tab='recipes';recipeId=null;$('#modal')?.close();
}

function ideaConvert(id){
  const x=inspirationRows.find(v=>v.id===id);if(!x)return;
  if(x.recipe_id){recipeId=x.recipe_id;portion=Number(rec(recipeId)?.portions||2);tab='recipes';render();return}
  newRecipe(false);
  const f=$('#newrecipe');f.dataset.inspirationId=x.id;
  for(const [k,v] of Object.entries({title:x.title,category:x.category,portions:x.portions,minutes:x.minutes??'',source_url:x.source_url||'',source_note:('Kochidee von '+nameOf(x.author_id)+(x.note?' · '+x.note:'')).slice(0,500),ingredients:x.ingredients,instructions:x.instructions}))if(f.elements[k])f.elements[k].value=v;
  const banner=document.createElement('p');banner.className='note-box';banner.textContent='Ergänzt bzw. prüft Zutaten, Mengen und Zubereitung. Das Foto der Kochidee wird automatisch übernommen.';f.prepend(banner);
  if(x.photo_path){const input=f.elements.image_path;input.value='';input.disabled=true;input.closest('label').hidden=true}
}

function ideaParseText(raw){
  const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),out={title:'',ingredients:[],instructions:[]};let mode='';
  const heading=/^(zutaten|ingredients|zubereitung|anleitung|instructions|preparation|method|directions)(?:\s*[:–-]\s*(.*))?$/i;
  for(const original of lines){
    const l=original.replace(/^[•●▪*–-]\s*/,'').trim(),h=l.match(heading);
    if(h){mode=/^(zutaten|ingredients)$/i.test(h[1])?'ingredients':'instructions';if(!h[2])continue;}
    const line=h?h[2]:l;
    if(!mode){if(!out.title&&!/^(pinterest|instagram|rewe)$/i.test(line)&&line.length<=100)out.title=line;continue}
    if(mode==='instructions'){out.instructions.push(line.replace(/^\d+[.)]\s*/,''));continue}
    if(/^(nährwerte|nutrition|kalorien|kcal|tipp|tips?)\b/i.test(line)){mode='';continue}
    const m=line.match(/^(\d+(?:[.,]\d+)?(?:\/\d+)?)\s*(kg|g|mg|ml|l|el|tl|tbsp|tsp|stück|st\.?|cups?|dose[n]?|bund|prise[n]?)?\s+(.+)$/i);
    if(m){let num=m[1].replace(',','.');if(num.includes('/')){let [a,b]=num.split('/').map(Number);num=b>0?String(a/b):''}out.ingredients.push(m[3].trim()+' | '+num+' | '+(m[2]||'Stück'))}
    else out.ingredients.push(line.replace(/\|/g,' ')+' | | ');
  }return {...out,ingredients:out.ingredients.join('\n'),instructions:out.instructions.join('\n')};
}

function fillIdeaText(){
  const f=$('#inspirationForm');if(!f)return;
  const d=ideaParseText(f.elements.raw_text.value);
  if(!d.ingredients&&!d.instructions){notify('Keine eindeutigen Abschnitte „Zutaten“/„Zubereitung“ gefunden. Text bitte manuell übernehmen.',true);return}
  if((f.elements.ingredients.value||f.elements.instructions.value)&&!confirm('Vorhandenen Rezeptentwurf durch den erkannten Text ersetzen?'))return;
  if(!f.elements.title.value&&d.title)f.elements.title.value=d.title;
  if(d.ingredients)f.elements.ingredients.value=d.ingredients;
  if(d.instructions)f.elements.instructions.value=d.instructions;
  notify('Textvorschlag übernommen. Bitte prüfen.');
}

function fillBowlIdea(){
  const f=$('#inspirationForm');if(!f)return;
  if((f.elements.ingredients.value||f.elements.instructions.value)&&!confirm('Vorhandenen Entwurf durch die Bowl-Vorlage ersetzen?'))return;
  if(!f.elements.title.value)f.elements.title.value='Rote-Bete-Hummus-Bowl';
  f.elements.category.value='vegan';f.elements.portions.value='2';f.elements.minutes.value='25';
  f.elements.ingredients.value='Quinoa (trocken) | 120 | g\nRote-Bete-Hummus | 200 | g\nGurke | 0.5 | Stück\nAvocado | 1 | Stück\nBabyspinat / Blattsalat | 100 | g\nBrokkoli | 150 | g\nGranatapfelkerne | 40 | g\nWalnüsse oder Sonnenblumenkerne | 30 | g\nZitronensaft | 1 | EL';
  f.elements.instructions.value='Quinoa nach Packungsanleitung garen.\nBrokkoli bissfest dünsten, Gurke und Avocado schneiden.\nSalat waschen und alle Zutaten in zwei Bowls anrichten.\nHummus, Granatapfelkerne, Nüsse und Zitronensaft dazugeben.';
  notify('Bowl-Vorlage eingefügt – kein automatisch erkanntes Rezept.');
}

async function runIdeaOCR(){
  const f=$('#inspirationForm'),file=f?.elements.photo?.files[0],status=$('#ocrStatus');if(!file){notify('Bitte zuerst einen Screenshot auswählen.',true);return}
  if(!status||ocrRunning)return;ocrRunning=true;
  const buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
  let worker=null;
  try{
    status.textContent='Texterkennung wird geladen …';
    if(!window.Tesseract)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Texterkennung konnte nicht geladen werden.'))};document.head.append(s)});
    worker=await window.Tesseract.createWorker(['deu','eng'],1,{logger:m=>{if(status.isConnected&&m.status==='recognizing text')status.textContent='Text wird gelesen: '+Math.round((m.progress||0)*100)+' %'}});
    const {data}=await worker.recognize(file);
    if(!f.isConnected)return;
    const raw=String(data.text||'').trim().slice(0,20000);
    if(!raw){status.textContent='Kein Text erkannt. Foto als Idee speichern.';return}
    f.elements.raw_text.value=raw;$('#ideaDraft').open=true;status.textContent='Text erkannt – bitte prüfen und ggf. übernehmen.';
  }catch(e){if(status.isConnected)status.textContent=e.message||'Texterkennung fehlgeschlagen. Manuelle Eingabe bleibt möglich.'}
  finally{if(worker)try{await worker.terminate()}catch{}ocrRunning=false;buttons.forEach(b=>b.disabled=false)}
}

async function handleIdeaAction(a,id){
  const x=inspirationRows.find(v=>v.id===id);
  if(a==='importrecipe'){openInspiration();return true}
  if(a==='ideaEdit'){openInspiration(id);return true}
  if(a==='ideaPreview'){showIdeaPreview(id);return true}
  if(a==='ideaAccept'){if(x)await acceptIdea(x);return true}
  if(a==='ideaConvert'){ideaConvert(id);return true}
  if(a==='ideaDelete'){if(x)await deleteIdea(x);return true}
  if(a==='ideaAI'){if(x)await analyzeIdea(x);return true}
  if(a==='ideaOCR'){await runIdeaOCR();return true}
  if(a==='ideaParse'){fillIdeaText();return true}
  if(a==='ideaBowl'){fillBowlIdea();return true}
  if(a==='ideaArchive'||a==='ideaRestore'){if(x)await actionWork(async()=>{await result(db.from('tat_inspirations').update({archived:a==='ideaArchive'}).eq('id',id).eq('household_id',house.id).is('recipe_id',null).select('id').single());$('#modal')?.close()});return true}
  if(a==='ideaShare'){if(x)await actionWork(()=>result(db.from('messages').insert({household_id:house.id,sender_id:user.id,body:'Neue Kochidee: '+x.title+(x.note?'\n'+x.note:'')+(safeWebUrl(x.source_url)?'\n'+safeWebUrl(x.source_url):'')+'\nDu findest sie unter Rezepte → Unsere Kochideen.'})),{message:'Im gemeinsamen Chat geteilt.'});return true}
  return false
}

function planRecipe(id){
 const r=rec(id);if(!r)return;
 dialog('In Wochenplan aufnehmen',`<form id="planrecipe"><input type="hidden" name="recipe_id" value="${esc(id)}"><p><b>${esc(r.title)}</b></p><label>Datum<input name="date" type="date" value="${today()}" required></label><label>Mahlzeit<select name="type">${options({breakfast:'Frühstück',lunch:'Mittagessen',dinner:'Abendessen'},'dinner')}</select></label><label>Portionen für euch zusammen<input name="portions" type="number" min="0.25" step="0.25" value="2" required></label><button>In Wochenplan speichern</button></form>`);
}

async function deleteIdea(x){
 if(!confirm('„'+x.title+'“ für euch beide endgültig löschen? Bereits erstellte Rezepte bleiben erhalten.'))return;
 let warning='';
 await actionWork(async()=>{
   await result(db.from('tat_inspirations').delete().eq('id',x.id).eq('household_id',house.id).is('recipe_id',null).select('id').single());$('#modal')?.close();
   if(x.photo_path){
     try{
       const {data,error}=await db.storage.from('tat-inspiration').remove([x.photo_path]);
       if(error||!data?.length)warning='Kochidee entfernt. Foto konnte nicht sicher gelöscht werden (ggf. noch in Benutzung).';
     }catch{warning='Kochidee entfernt. Fotospeicher bitte prüfen.'}
   }
   if(warning){await load();render();notify(warning,true)}
 },{message:'',reload:true});
 if(!warning&&!inspirationRows.some(v=>v.id===x.id))notify('Kochidee gelöscht.');
}
async function analyzeIdea(x){
 if(!x.photo_path)return;
 if(hasIdeaDraft(x)&&!confirm('Vorhandenen Entwurf durch eine neue KI-Analyse ersetzen?'))return;
 if(!confirm('Dieses Foto und die Rezeptnotiz zur KI-Analyse an die OpenAI-API senden? Die Analyse kann API-Kosten verursachen. Zutaten und Mengen sind Vorschläge.'))return;
 if(loading)return;
 await actionWork(async()=>{
   const {data,error}=await db.functions.invoke('tat-recipe-ai',{body:{idea_id:x.id}});
   if(error){
     let info='';
     try{info=(await error.context?.json())?.error||''}catch{}
     throw Error(info||'KI-Bildanalyse noch nicht erreichbar. Edge Function und API-Schlüssel in Supabase einrichten.');
   }
   const d=data?.draft;
   if(!d||!Array.isArray(d.ingredients)||!d.ingredients.length||!Array.isArray(d.instructions)||!d.instructions.length)throw Error('Kein vollständiger Rezeptvorschlag erhalten.');
   const clean=v=>String(v??'').replace(/[|\r\n]/g,' ').trim();
   const warning='KI-Vorschlag, bitte prüfen: '+String(d.uncertainty||'Zutaten und Mengen geschätzt.');
   const draft={
    title:clean(d.title).slice(0,200)||'KI-Rezeptvorschlag',
    category:Object.hasOwn(CATS,d.category)?d.category:'other',
    portions:Number(d.portions)>0?Math.max(.25,Math.round(Number(d.portions)*4)/4):2,
    minutes:Number.isFinite(d.minutes)&&d.minutes>=0?Math.round(d.minutes):null,
    ingredients:d.ingredients.filter(z=>clean(z.name)).map(z=>clean(z.name)+' | '+(typeof z.amount==='number'&&Number.isFinite(z.amount)&&z.amount>=0?z.amount:'')+' | '+clean(z.unit)).join('\n').slice(0,16000),
    instructions:d.instructions.map(clean).filter(Boolean).join('\n').slice(0,16000),
    note:(String(x.note||'').split('\nKI-Vorschlag, bitte prüfen:')[0]+'\n'+warning).trim().slice(0,4000)
   };
   if(!parseIngredients(draft.ingredients).length||!draft.instructions)throw Error('Kein vollständiger Entwurf erhalten.');
   await result(db.from('tat_inspirations').update(draft).eq('id',x.id).eq('household_id',house.id).is('recipe_id',null).eq('archived',false).select('id').single());
   await load();render();showIdeaPreview(x.id);
 },{reload:false,message:''});
}

function recipeIdeaNote(r){const x=inspirationRows.find(v=>v.recipe_id===r.id);return x?.note?`<details class="idea-note-detail spacer-top"><summary>Notiz und Hinweise zum Rezeptentwurf</summary><p class="idea-note">${esc(x.note)}</p></details>`:''}
