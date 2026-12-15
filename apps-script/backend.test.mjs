import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');
const sample = {
  postcode:'8003', municipality:'Zürich', fullName:'TEST Anfrage', notes:'',
  contactMethod:'email', contact:'test+garden@example.com', gardenSize:'100-300',
  tasks:['lawn','hedges'], frequency:'monthly', privacyAccepted:'yes', website:''
};
function harness() {
  const rows=[], messages=[], properties=new Map();
  let failMail=false, failFlush=false, busy=false;
  const book={
    getId:()=> 'test-private-sheet', getName:()=> 'Gartenpflege Abo Zürich – Kundenanfragen',
    getSheetByName:n=>n==='Anfragen'?sheet:null, getUrl:()=> 'https://docs.google.com/spreadsheets/d/test-private-sheet/edit',
    toast:()=>{}
  };
  const sheet={
    getParent:()=>book, getSheetId:()=>42, getLastRow:()=>rows.length,
    getMaxRows:()=>100, insertRowsAfter:()=>{},
    getRange(row, col, h=1, w=1) {
      return {
        getDisplayValues:()=>Array.from({length:h}, (_,i)=>Array.from({length:w},(_,j)=>String(rows[row+i-1]?.[col+j-1] ?? ''))),
        getDisplayValue:()=>String(rows[row-1]?.[col-1] ?? ''),
        setValues(v){ assert(busy); rows[row-1] = [...v[0]]; },
        setValue(v){ assert(busy); rows[row-1][col-1]=v; },
        createTextFinder(v){ return {matchEntireCell(){return this;}, findNext(){
          const i=rows.findIndex((cells,j)=>j>=row-1&&j<row+h-1&&cells[col-1]===v);
          return i<0?null:{getRow:()=>i+1};
        }}; }
      };
    }
  };
  const sandbox = vm.createContext({
    SpreadsheetApp:{getActiveSpreadsheet:()=>book, openById:id=>id===book.getId()?book:null,
      flush(){if(failFlush){failFlush=false;throw new Error('temporary flush failure');}},
      getActiveRange:()=>({getNumRows:()=>1,getRow:()=>2,getSheet:()=>sheet})},
    Session:{getEffectiveUser:()=>({getEmail:()=> 'owner@example.com'})},
    PropertiesService:{getScriptProperties:()=>({setProperties(o){for(const [k,v] of Object.entries(o)) properties.set(k,v);},
      getProperty:k=>properties.get(k),setProperty(k,v){assert(v.length<9000); properties.set(k,v);}})},
    LockService:{getScriptLock:()=>({tryLock(){if(busy)return false;busy=true;return true;},releaseLock(){busy=false;}})},
    MailApp:{getRemainingDailyQuota:()=>100,sendEmail(o){
      assert(rows.some(row=>row[13]==='In Bearbeitung' && o.subject.endsWith(row[0])));
      if(failMail)throw new Error('temporary mail failure'); messages.push(o);
    }},
    Utilities:{getUuid:randomUUID, formatDate:()=> '20261215', DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf-8'},
      computeDigest:(alg,value)=>createHash(alg).update(value).digest(),base64EncodeWebSafe:b=>b.toString('base64url')},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:v=>({setMimeType:()=>v})}, console:{warn(){},error(){}}
  });
  vm.runInContext(source, sandbox);
  rows.push(Array.from(vm.runInContext('HEADERS',sandbox)));
  assert.equal(sandbox.configureBackend().mailAuthorized, true);
  return {
    post:(data=sample,type='application/json')=>JSON.parse(sandbox.doPost({postData:{type,contents:JSON.stringify(data)}})),
    postText:(contents)=>JSON.parse(sandbox.doPost({postData:{type:'text/plain;charset=UTF-8',contents}})),
    get:(query={})=>JSON.parse(sandbox.doGet(query)), retry:()=>sandbox.retrySelectedNotification(),
    rows, messages, properties, setFailMail:v=>{failMail=v;}, failFlush:()=>{failFlush=true;}
  };
}

test('GET has only a generic health response, no records or customer data', ()=>{
  const a=harness(); a.post();
  assert.deepEqual(a.get({parameter:{reference:a.rows[1][0]}}),{ok:true,service:'gartenpflege-api-v1'});
});

test('valid request saved before email; compact durable exact replay reuses receipt without new email', ()=>{
  const a=harness(); const first=a.post();
  assert.match(first.reference,/^GP-20261215-[A-F0-9]{16}$/);
  assert.deepEqual(first,{ok:true,reference:a.rows[1][0]});
  assert.equal(a.rows[1][12],'Neu'); assert.equal(a.rows[1][13],'Gesendet'); assert.equal(a.messages.length,1);
  assert.equal(a.messages[0].to,'owner@example.com');
  assert.match(a.messages[0].body,/docs\.google\.com\/spreadsheets\/d\/test-private-sheet/);
  assert(!a.messages[0].body.includes(sample.contact));
  assert(!a.properties.get('RECENT_SUBMISSIONS_V1').includes(sample.contact));
  assert.deepEqual(a.post({...sample,tasks:[...sample.tasks].reverse()}),{...first,duplicate:true});
  assert.equal(a.rows.length,2); assert.equal(a.messages.length,1);
});

test('invalid, unexpected sizes, duplicate tasks, honeypot, invalid Swiss format, long input, and spam fail closed', ()=>{
  const a=harness();
  for(const data of [
    null, [], {...sample, postcode:'0000'}, {...sample,postcode:'80003'},
    {...sample, frequency:'daily'}, {...sample,gardenSize:'toString'},
    {...sample, tasks:['lawn','lawn']}, {...sample,website:'filled'}, {...sample,privacyAccepted:true},
    {...sample, contact:'someone@@example.ch'}, {...sample,contactMethod:'phone',contact:'+49 172 5555555'},
    {...sample, notes:'https://a.ch https://b.ch https://c.ch'}, {...sample, notes:'a'.repeat(1001)}
  ]) assert.deepEqual(a.post(data),{ok:false,code:'invalid'});
  assert.deepEqual(a.post(sample,'text/plain'),{ok:false,code:'invalid'});
  assert.equal(a.rows.length,1); assert.equal(a.messages.length,0);
});

test('formula-like user fields are escaped and Swiss phone normalized', ()=>{
  const a=harness();
  assert.equal(a.post({...sample,fullName:'=1+1',municipality:'@Zürich',notes:'  +1+1',
    contactMethod:'phone',contact:'+41 (0) 79 123 45 67'}).ok,true);
  assert.equal(a.rows[1][2],"'=1+1");
  assert.equal(a.rows[1][4],"'@Zürich");
  assert.equal(a.rows[1][9],"'+41791234567");
  assert.equal(a.rows[1][10],"'+1+1");
});

test('rate limiting is durable, per contact and global; exact retries are not blocked', ()=>{
  const a=harness();
  const original=a.post();
  assert(a.post({...sample,notes:'2'}).ok); assert(a.post({...sample,notes:'3'}).ok);
  assert.deepEqual(a.post({...sample,notes:'4'}),{ok:false,code:'rate_limited'});
  for(let n=0;n<12;n++) assert(a.post({...sample,contact:'test'+n+'@example.com'}).ok);
  assert.deepEqual(a.post({...sample,contact:'throttled@example.com'}),{ok:false,code:'rate_limited'});
  assert.deepEqual(a.post(),{...original,duplicate:true});
});

test('delivery failure still succeeds, preserves data and allows owner retry without duplicate sends', ()=>{
  const a=harness();
  a.setFailMail(true);
  assert(a.post().ok); assert.equal(a.rows[1][13],'Fehlgeschlagen');
  a.setFailMail(false);
  a.retry(); a.retry();
  assert.equal(a.messages.length,1); assert.equal(a.rows[1][13],'Gesendet');
});

test('uncertain write is not falsely reported; retry returns existing reference, no duplicate row', ()=>{
  const a=harness(); a.failFlush();
  assert.deepEqual(a.post(),{ok:false,code:'unavailable'});
  const r=a.post();
  assert.equal(r.ok,true); assert.equal(r.duplicate,true); assert.equal(a.rows.length,2);
  assert.equal(a.rows[1][13],'Ausstehend'); a.retry(); assert.equal(a.rows[1][13],'Gesendet');
});

test('public simple POST accepts only the fixed demo marker and stores synthetic values unchanged', () => {
  const a=harness();
  for (const text of ['', '{}', JSON.stringify(sample), 'gartenpflege-poc-synthetic-v1\n']) {
    assert.deepEqual(a.postText(text), {ok:false,code:'invalid'});
  }
  assert.equal(a.rows.length,1);
  const result=a.postText('gartenpflege-poc-synthetic-v1');
  assert.equal(result.ok,true);
  assert.equal(result.mode,'poc');
  assert.equal(a.rows[1][2],'POC TEST – keine Kundenanfrage');
  assert.equal(a.rows[1][9],'poc-test@example.invalid');
  assert.equal(a.messages.length,1);
  const repeated=a.postText('gartenpflege-poc-synthetic-v1');
  assert.deepEqual(repeated,{ok:true,reference:result.reference,duplicate:true,mode:'poc'});
  assert.equal(a.rows.length,2);
  assert.equal(a.messages.length,1);
  assert.equal(a.post().mode,undefined);
});
