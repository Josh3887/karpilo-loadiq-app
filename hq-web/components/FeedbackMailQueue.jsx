'use client';
import {useEffect,useRef,useState} from 'react';

const endpoint='/api/aws/feedback-mail';
async function read(url,options={}) {
  const response=await fetch(url,{cache:'no-store',...options});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Feedback mail unavailable');
  return data;
}
export default function FeedbackMailQueue({refresh}) {
  const [page,setPage]=useState(null),[offset,setOffset]=useState(0);
  const [message,setMessage]=useState(null),[reason,setReason]=useState('');
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const lock=useRef(false),generation=useRef(0);
  useEffect(()=>{
    const current=++generation.current;setError('');setPage(null);setMessage(null);setReason('');
    read(endpoint+'?offset='+offset).then(data=>{if(current===generation.current)setPage(data);})
      .catch(e=>{if(current===generation.current)setError(e.message);});
    return()=>{generation.current++};
  },[refresh,offset]);
  async function select(id) {
    if(lock.current)return;
    const current=++generation.current;setMessage(null);setReason('');setNotice('');setError('');
    try {const data=await read(endpoint+'?id='+id);if(current===generation.current)setMessage(data.message);}
    catch(e){if(current===generation.current)setError(e.message);}
  }
  async function review(event) {
    event.preventDefault();if(!message||lock.current)return;
    lock.current=true;setBusy(true);setError('');setNotice('');const current=generation.current;
    try {
      const updated=await read(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:message.id,reviewed:!message.reviewed,expectedVersion:message.version,reason})});
      if(current!==generation.current)return;
      setMessage({...message,...updated});setReason('');setNotice('Review state saved in AWS. No reply was sent.');
      setPage(old=>({...old,messages:old.messages.map(item=>item.id===updated.id?{...item,...updated}:item)}));
    }catch(e){if(current===generation.current)setError(e.message);}
    finally{lock.current=false;setBusy(false);}
  }
  function move(next){if(!lock.current){generation.current++;setMessage(null);setOffset(next);}}
  return <section className="panel">
    <h2>Feedback email intake</h2>
    <p className="muted">A separate queue for manual review. Sender addresses are unverified. These messages are not subscriber conversations or public reviews.</p>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!page&&!error&&<p>Loading email intake…</p>}
    {page&&!page.messages.length&&<p>No feedback email has been received in this queue.</p>}
    <div className="feedback-layout"><div>
      {page?.messages.map(item=><button key={item.id} className={'feedback-item '+(message?.id===item.id?'selected':'')} disabled={busy} onClick={()=>void select(item.id)}>
        <strong>{item.subject||'(No subject)'}</strong><span>{item.sender}</span>
        <small>{item.reviewed?'Reviewed':'Awaiting review'} · {new Date(item.received_at).toLocaleString()}</small>
      </button>)}
      <div className="chips">
        {offset>0&&<button disabled={busy} onClick={()=>move(Math.max(0,offset-50))}>Previous emails</button>}
        {page?.nextOffset!=null&&<button disabled={busy} onClick={()=>move(page.nextOffset)}>Next emails</button>}
      </div>
    </div><div>{message?<article className="feedback-detail">
      <h3>{message.subject||'(No subject)'}</h3>
      <p>Claimed sender: {message.sender}</p>
      <p className="muted">Received {new Date(message.received_at).toLocaleString()} · {message.attachment_count} attachments (not downloaded)</p>
      {message.truncated&&<p role="status">This message exceeds the intake display limit. Inspect the original in the provider mailbox.</p>}
      <p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message.body||'(No text content)'}</p>
      <form onSubmit={review}>
        <label htmlFor="feedback-mail-reason">Review note</label>
        <textarea id="feedback-mail-reason" value={reason} onChange={e=>setReason(e.target.value)} disabled={busy} required maxLength={500} rows={3}/>
        <button disabled={busy||!reason.trim()}>{busy?'Saving…':message.reviewed?'Mark unreviewed':'Mark reviewed'}</button>
      </form>
    </article>:<p className="muted">Select an email to inspect its text and record your review.</p>}</div></div>
  </section>;
}
