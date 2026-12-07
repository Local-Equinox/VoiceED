 'use client';
import { useBlockingLoading } from '@/components/shared/GlobalLoading';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuthContext } from '@/context/AuthContext';
import { accountRequest } from '@/services/account';
import { submitReportAuthenticated, submitReportAnonymous, submitReportGuest } from '@/services/reports';
import { REPORT_CATEGORIES, REPORT_PERSPECTIVES, REPORT_STEPS, asksPerspective, reporterFromProfile, emptyReporter, localIncidentTime, reporterError, detailsError, evidenceError, reportPayload, submissionKey } from '@/lib/reportSubmission';
import styles from './ReportSubmission.module.css';

const CONTACT_FIELDS = [
  { name: 'full_name', label: 'Full name', type: 'text', autoComplete: 'name' },
  { name: 'email', label: 'Email address', type: 'email', autoComplete: 'email' },
  { name: 'other_contact', label: 'Another way to reach you', type: 'text' },
];

export function ReportSubmission() {
  const { currentUser, isLoading }=useAuthContext();
  const [step,setStep]=useState(1);
  const [furthest,setFurthest]=useState(1);
  const [anonymous,setAnonymous]=useState(false);
  const [reporter,setReporter]=useState(()=>reporterFromProfile(currentUser));
  const [contactEmail,setContactEmail]=useState('');
  const [details,setDetails]=useState({title:'',category:'',incident_date:'',location:'',perspective:'',description:''});
  const [files,setFiles]=useState([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useBlockingLoading(busy);
  const [receipt,setReceipt]=useState(null);
  const [copyMessage,setCopyMessage]=useState('');
  const submitting=useRef(false);
  const identityEdited=useRef(false);
  const anonymousRef=useRef(false);
  const heading=useRef(null);
  const lastStep=useRef(step);
  useEffect(()=>{
    let active=true;
    if(!currentUser?.id)return;
    accountRequest('/auth/me').then(profile=>{if(active&&!anonymousRef.current&&!identityEdited.current)setReporter(reporterFromProfile(profile));}).catch(()=>{if(active)setError('Unable to refresh your profile. Check the displayed information before continuing.');});
    return()=>{active=false;};
  },[currentUser?.id]);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'nearest' });
  }, [step]);
  const identityError=()=>details.category
    ? reporterError(reporter,anonymous,contactEmail)
    : 'Select a report category.';
  const move=target=>{
    if(busy||receipt||target===4||target>furthest+1)return;
    const invalid=target>1 ? identityError()||(target>2?detailsError(details):'') : '';
    if(invalid){setError(invalid);return;}
    if(target===2&&!details.incident_date)setDetails(previous=>({...previous,incident_date:localIncidentTime()}));
    setError('');setStep(target);setFurthest(previous=>Math.max(previous,target));
  };
  const toggleAnonymous=checked=>{
    anonymousRef.current=checked;setAnonymous(checked);identityEdited.current=false;
    setReporter(checked?emptyReporter():reporterFromProfile(currentUser));setContactEmail('');setError('');
  };
  const selectFiles=event=>{
    const selected=Array.from(event.target.files||[]);
    const next = [...files, ...selected.filter(file => !files.some(old =>
      old.name === file.name && old.size === file.size && old.lastModified === file.lastModified
    ))];
    const invalid = next.map(evidenceError).find(Boolean);
    if (invalid) setError(invalid);
    else if (next.length > 10 || next.reduce((total, file) => total + file.size, 0) > 50 * 1024 * 1024) {
      setError('Choose up to 10 attachments totaling 50 MB or less.');
    } else {
      setFiles(next);
      setError('');
    }
    event.target.value='';
  };
  const submit=async()=>{
    if(submitting.current||receipt)return;
    const invalid=identityError()||detailsError(details)||files.map(evidenceError).find(Boolean);
    if(invalid){setError(invalid);return;}
    submitting.current=true;setBusy(true);setError('');
    try{
      const payload=reportPayload(reporter,details,anonymous,contactEmail);
      const key=await submissionKey(payload,files,anonymous?'anonymous':currentUser?.id||'guest');
      const send=anonymous?submitReportAnonymous:currentUser?submitReportAuthenticated:submitReportGuest;
      const result=await send(payload,files,key);
      // A successful API response with a saved code is authoritative even when an
      // older backend omits the newer notification/private-link receipt fields.
      if(result?.success===false||!/^VED-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(result?.tracking_code))throw new Error('The server response did not include a saved tracking ID. Keep your entries unchanged and retry to retrieve the same submission.');
      setReceipt(result);setStep(4);setFurthest(4);
    }catch(err){setError(err.message||'Unable to submit. Your entries have been kept; you can retry.');}
    finally{submitting.current=false;setBusy(false);}
  };
  const hasPrivateLink=typeof receipt?.tracking_access_token==='string'&&Boolean(receipt.tracking_access_token.trim());
  const privatePath=receipt?`/track/${receipt.tracking_code}${hasPrivateLink?`#access=${encodeURIComponent(receipt.tracking_access_token)}`:''}`:'';
  const copy=async privateLink=>{
    try{await navigator.clipboard.writeText(privateLink?`${window.location.origin}${privatePath}`:receipt.tracking_code);setCopyMessage(privateLink?'Private tracking link copied.':'Tracking ID copied.');}
    catch{setCopyMessage('Copy failed. Select and save the tracking ID or private link manually.');}
  };
  const category=REPORT_CATEGORIES.find(([value])=>value===details.category)?.[1];
  const locationLabel = details.category === 'facilities' ? 'Building or specific location' : 'Location';
  return <section className={styles.wizard} aria-labelledby="report-submit-title">
    <div className="wellness-card">
      <div className="card-header"><div className="card-icon"><i className="fas fa-shield-alt" /></div><h3 id="report-submit-title">Submit a Report</h3></div>
      <div className={`card-body ${styles.body}`}>
        <h4 ref={heading} tabIndex={-1} className={styles.stepTitle}>Step {step}: {REPORT_STEPS[step-1]}</h4>
        {error&&<p className="error-message" role="alert">{error}</p>}
        <div className={styles.step} key={step}>
          {step===1&&<>
            <div className="form-group">
              <label htmlFor="incidentCategory">Report category</label>
              <select id="incidentCategory" required value={details.category} onChange={event=>setDetails({...details,category:event.target.value,perspective:''})}>
                <option value="">Select a category</option>
                {REPORT_CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <label className={styles.anonymous}><input type="checkbox" checked={anonymous} onChange={event=>toggleAnonymous(event.target.checked)} /> Submit Anonymously</label>
            {anonymous?<><p>Anonymous reports have no account link. Evidence, system logs and any details you share can identify you.</p><div className="form-group"><label htmlFor="anonymous-contact">Contact email (optional)</label><input id="anonymous-contact" type="email" value={contactEmail} onChange={event=>setContactEmail(event.target.value)} maxLength={255} /><small>Leave this blank if you prefer to keep your email private.</small></div></>:<>
              <p>Enter your name and at least one way to reach you. {currentUser && 'Edits apply only to this report.'}</p>
              <div className={styles.fields}>
                {CONTACT_FIELDS.map(({name,label,type,autoComplete})=>(
                  <div className="form-group" key={name}>
                    <label htmlFor={`report-${name}`}>{label}</label>
                    <input id={`report-${name}`} type={type} autoComplete={autoComplete} required={name==='full_name'} maxLength={255} value={reporter[name]} onChange={event=>{identityEdited.current=true;setReporter({...reporter,[name]:event.target.value});}} />
                  </div>
                ))}
              </div>
            </>}
          </>}
          {step===2&&<>
            <div className="form-group"><label htmlFor="complaintTitle">Complaint title</label><input id="complaintTitle" required maxLength={200} value={details.title} onChange={event=>setDetails({...details,title:event.target.value})} placeholder="Give your complaint a short, descriptive title" /></div>
            <div className={styles.fields}>
              <div className="form-group"><label htmlFor="incidentDate">Date &amp; Time of Incident</label><input id="incidentDate" type="datetime-local" required value={details.incident_date} onChange={event=>setDetails({...details,incident_date:event.target.value})} /></div>
              <div className="form-group"><label htmlFor="incidentLocation">{locationLabel} (optional)</label><input id="incidentLocation" maxLength={255} value={details.location} onChange={event=>setDetails({...details,location:event.target.value})} /></div>
            </div>
            {asksPerspective(details.category)&&<div className="form-group">
              <label htmlFor="incidentPerspective">How did you learn about the incident? (optional)</label>
              <select id="incidentPerspective" value={details.perspective} onChange={event=>setDetails({...details,perspective:event.target.value})}>
                <option value="">Select an answer</option>
                {REPORT_PERSPECTIVES.map(perspective=><option key={perspective}>{perspective}</option>)}
              </select>
            </div>}
            <div className="form-group"><label htmlFor="incidentDescription">Description</label><textarea id="incidentDescription" rows={5} required maxLength={50000} value={details.description} onChange={event=>setDetails({...details,description:event.target.value})} /></div>
            <div className="form-group"><label htmlFor="evidenceUpload">Evidence (optional)</label><input id="evidenceUpload" type="file" multiple accept=".png,.jpg,.jpeg,.pdf" onChange={selectFiles} /><small>PNG, JPG, JPEG or PDF, up to 10 files, 25 MB per file and 50 MB total. Avoid evidence that identifies you if anonymity matters.</small></div>
            <ul className={styles.files}>{files.map((file,index)=><li key={`${file.name}:${index}`}><span>{file.name} ({(file.size/1024/1024).toFixed(2)} MB)</span><button type="button" className={styles.textButton} onClick={()=>setFiles(previous=>previous.filter((_,i)=>i!==index))} aria-label={`Remove ${file.name}`}>Remove</button></li>)}</ul>
          </>}
          {step===3&&<div className={styles.review}>
            <h5>Reporter Information</h5>
            {anonymous?<p>{contactEmail ? `Anonymous with optional contact email ${contactEmail}` : 'Anonymous'}</p>:<dl>{CONTACT_FIELDS.filter(({name})=>reporter[name].trim()).map(({name,label})=><div key={name}><dt>{label}</dt><dd>{reporter[name]}</dd></div>)}</dl>}
            <h5>Incident Information</h5><dl><div><dt>Complaint title</dt><dd>{details.title}</dd></div><div><dt>Report category</dt><dd>{category}</dd></div><div><dt>Date &amp; Time</dt><dd>{new Date(details.incident_date).toLocaleString()}</dd></div><div><dt>{locationLabel}</dt><dd>{details.location||'Not provided'}</dd></div>{asksPerspective(details.category)&&details.perspective&&<div><dt>Reporting perspective</dt><dd>{details.perspective}</dd></div>}<div><dt>Description</dt><dd className={styles.description}>{details.description}</dd></div><div><dt>Evidence</dt><dd>{files.length?files.map(file=>file.name).join(', '):'No attachments'}</dd></div></dl>
            <section className={styles.privacy} aria-labelledby="report-privacy">
              <h5 id="report-privacy">Privacy and confidentiality</h5>
              <p>Authorized staff can review your report. If they refer it to another office, that office may receive details, attachments or contact information needed to handle the concern.</p>
              <p>VoiceED restricts access to report details and attachments. Keep your private tracking link confidential. <Link href="/contacts">Contact VoiceED</Link> to ask about retention or request access or deletion. <Link href="/privacy">Read the privacy policy</Link>.</p>
            </section>
          </div>}
          {step===4&&receipt&&<div className={styles.success}>
            <h5>Report Submitted Successfully</h5><p>Your report has been received. Keep your tracking ID to monitor its progress.</p>
            <code className={styles.code}>{receipt.tracking_code}</code>{receipt.created_at&&!Number.isNaN(new Date(receipt.created_at).getTime())&&<p>Submitted {new Date(receipt.created_at).toLocaleString()}</p>}
            {receipt.email_notification==='accepted'?<p>The tracking email was accepted for sending. Delivery has not been confirmed.</p>:receipt.email_notification==='not_requested'?<p>No email was provided. Copy and securely save your tracking ID and any private tracking link before leaving.</p>:<p role="status">Your report was submitted successfully, but we couldn't confirm the tracking email. Please copy and save your tracking ID and any available private link.</p>}
            {hasPrivateLink?<p>The code alone shows limited status. Your private tracking link unlocks detailed updates and any shared evidence; keep it private.</p>:<p role="status">The server returned your saved tracking ID but no private tracking link. Save this ID; do not submit another report. Detailed tracking may require your account or assistance from support.</p>}
            <div className={styles.successActions}><button type="button" className="submit-btn" onClick={()=>copy(false)}>Copy Tracking ID</button>{hasPrivateLink&&<button type="button" className="submit-btn" onClick={()=>copy(true)}>Copy Private Tracking Link</button>}<Link className="submit-btn" href={privatePath}>Go to Report Tracking</Link><Link className={styles.secondary} href={currentUser?'/dashboard':'/services'}>Return to {currentUser?'Dashboard':'Services'}</Link></div>
            {copyMessage&&<p role="status">{copyMessage}</p>}
          </div>}
        </div>
        {step<4&&<div className={styles.actions}>
          {step>1&&<button type="button" className={styles.secondary} disabled={busy} onClick={()=>move(step-1)}>Back</button>}
          {step<3?<button type="button" className="submit-btn" disabled={busy||isLoading} onClick={()=>move(step+1)}>Next</button>:<button type="button" className="submit-btn" disabled={busy} onClick={submit}>{busy?'Submitting...':'Submit Report'}</button>}
        </div>}
      </div>
    </div>
    <ol className={styles.progress} aria-label="Report submission progress">{REPORT_STEPS.map((label,index)=><li key={label}><button type="button" aria-current={step===index+1?'step':undefined} className={`${styles.indicator} ${index+1<step?styles.completed:''}`} disabled={busy||Boolean(receipt)||index+1>furthest||index===3} onClick={()=>move(index+1)}><span>{index+1<step?'\u2713':index+1}</span><small>{label}</small></button></li>)}</ol>
  </section>;
}
