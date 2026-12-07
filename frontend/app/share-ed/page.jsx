"use client";

import { Pagination } from '@/components/shared/Pagination';
import ConfirmationDialog from '@/components/shared/ConfirmationDialog';
import { LoadingLogo, useBlockingLoading } from '@/components/shared/GlobalLoading';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Navbar, Footer } from '@/components/shared';
import { useAuth } from '@/hooks';
import { useModals } from '@/components/shared/GlobalModals';
import { shareErrorMessage, shareService } from '@/services/share';
import { downloadMaterial, getMaterialExtension } from '@/lib/downloadMaterial';
import './share.css';

const PAGE_SIZE = 6;
const canPreview = material => ['application/pdf', 'image/png', 'image/jpeg'].includes(material.file_type);
const resourceIcon = material => material.file_type?.startsWith('image/') ? 'fas fa-file-image'
  : getMaterialExtension(material) === 'pdf' ? 'fas fa-file-pdf' : 'fas fa-file-alt';

function ShareError({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="share-feedback" role="alert">
      <i className="fas fa-exclamation-circle" aria-hidden="true" />
      <p>{message}</p>
      {onRetry && <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

export default function ShareEd() {
  const pathname = usePathname();
  const { isLoggedIn, isLoading, currentUser } = useAuth();
  const { setSettingsOpen, setUserMenuOpen, setLoginRequiredOpen } = useModals();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [downloadError, setDownloadError] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploading, setUploading] = useState(false);
  useBlockingLoading(uploading);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [type, setType] = useState('');
  const [format, setFormat] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [mine, setMine] = useState(false);
  const [locationReady, setLocationReady] = useState(false);
  const [subjects, setSubjects] = useState([]);
  const [subjectError, setSubjectError] = useState('');
  const [subjectRevision, setSubjectRevision] = useState(0);
  const [sort, setSort] = useState('newest');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const uploadLock = useRef(false);
  const uploadDialog = useRef(null);
  const identity = useRef(currentUser?.id);
  identity.current = currentUser?.id;
  const [preview, setPreview] = useState(null);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [selectedFile, setSelectedFile] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const readLocation = () => { setMine(typeof window !== 'undefined' && new URLSearchParams(window.location?.search || '').get('mine') === '1'); setPage(1); setLocationReady(true); };
    readLocation();
    if (typeof window !== 'undefined') window.addEventListener?.('popstate', readLocation);
    return () => { if (typeof window !== 'undefined') window.removeEventListener?.('popstate', readLocation); };
  }, []);

  useEffect(() => {
    if (search.trim() === debouncedSearch) return;
    const timer = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);
  useEffect(() => {
    const controller = new AbortController();
    if (isLoading || !locationReady) return () => controller.abort();
    setMaterials([]); setTotal(0); setHasMore(false); setLoading(isLoggedIn); setListError(''); setDownloadError(null);
    if (!isLoggedIn) return () => controller.abort();
    const load = async () => {
      try {
        const data = await shareService.getMaterials({ page, limit: PAGE_SIZE, envelope: true,
          search: debouncedSearch, subject: subject || undefined, resource_type: type || undefined,
          file_format: format || undefined, sort, ...(mine ? { mine: true } : {}) }, { signal: controller.signal });
        if (!data || !Array.isArray(data.items)) throw new Error('Unable to read study materials.');
        if (!controller.signal.aborted) {
          setMaterials(data.items); setTotal(data.total); setHasMore(data.has_more);
          if (page > 1 && data.items.length === 0) setPage(Math.max(1, data.total_pages || 1));
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setListError(shareErrorMessage(err, 'Unable to load study materials. Please try again.'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    load();
    return () => controller.abort();
  }, [isLoggedIn, isLoading, currentUser?.id, revision, page, debouncedSearch, subject, type, format, sort, mine, locationReady]);
  useEffect(() => {
    const controller = new AbortController();
    setSubjects([]); setSubjectError('');
    if (!isLoading && isLoggedIn) shareService.getSubjects({ signal: controller.signal })
      .then(values => {
        if (!Array.isArray(values)) throw new Error('Unexpected subject list');
        if (!controller.signal.aborted) setSubjects(values);
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          setSubjectError(shareErrorMessage(err, 'Unable to load subjects. You can still use the other filters.'));
        }
      });
    return () => controller.abort();
  }, [isLoading, isLoggedIn, currentUser?.id, subjectRevision]);
  useEffect(() => { setUploadOpen(false); setPreview(null); setSelectedFile(null); setUploadError(''); }, [currentUser?.id]);
  useEffect(() => {
    if (!uploadOpen) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; uploadDialog.current?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [uploadOpen]);
  const closeUpload = () => { if (!uploadLock.current) { setUploadOpen(false); setSelectedFile(null); setUploadError(''); } };
  const modalKeys = event => {
    if (event.key === 'Escape') { event.stopPropagation(); closeUpload(); }
    if (event.key !== 'Tab') return;
    const nodes = Array.from(uploadDialog.current.querySelectorAll('button:not(:disabled),input:not(:disabled):not([type="file"]),textarea:not(:disabled),[role="button"][tabindex="0"]'));
    if (!nodes.length) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === nodes[0] || document.activeElement === uploadDialog.current)) { event.preventDefault(); nodes[nodes.length - 1].focus(); }
    else if (!event.shiftKey && document.activeElement === nodes[nodes.length - 1]) { event.preventDefault(); nodes[0].focus(); }
  };
  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    let url;
    if (canPreview(preview)) {
      shareService.getFile(preview.id, { signal: controller.signal })
        .then(blob => {
          if (controller.signal.aborted) return;
          url = URL.createObjectURL(blob);
          setPreviewFile({ id: preview.id, url });
        })
        .catch(err => {
          if (!controller.signal.aborted) {
            setPreviewFile({ id: preview.id, error: shareErrorMessage(err, 'Unable to load this preview. Try again or download the file.') });
          }
        });
    }
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [preview, previewRevision]);

  const formats = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpeg'];

  const selectFile = file => {
    if (!file) return;
    setSelectedFile(file);
    setUploadError('');
  };
  const handleUpload = async event => {
    event.preventDefault();
    if (!isLoggedIn) { setLoginRequiredOpen(true); return; }
    if (uploadLock.current) return;
    const owner = currentUser?.id;
    setUploadError('');
    setSuccess('');
    if (!selectedFile) { setUploadError('Please select a file.'); return; }
    if (selectedFile.size > 25 * 1024 * 1024) { setUploadError('Files must be 25 MB or smaller.'); return; }
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set('file', selectedFile);
    body.set('is_anonymous', form.elements.is_anonymous.checked ? 'true' : 'false');
    uploadLock.current = true; setUploading(true);
    try {
      await shareService.uploadMaterial(body);
      if (identity.current !== owner) return;
      form.reset();
      setSelectedFile(null);
      setSuccess('Your study material has been uploaded.');
      setUploadOpen(false);
      setPage(1);
      setRevision(value => value + 1);
      setSubjectRevision(value => value + 1);
    } catch (err) {
      if (identity.current === owner) {
        setUploadError(shareErrorMessage(err, 'Unable to upload this file. Check the file and try again.'));
      }
    } finally { uploadLock.current = false; setUploading(false); }
  };
  const download = async material => {
    const owner = currentUser?.id;
    setDownloadError(null);
    try {
      const blob = await shareService.getFile(material.id);
      if (identity.current !== owner) return;
      downloadMaterial(blob, material);
    } catch (err) {
      if (identity.current === owner) {
        setDownloadError({
          id: material.id,
          message: shareErrorMessage(err, 'Unable to download this file. Please try again.'),
        });
      }
      return;
    }
    try {
      const updated = await shareService.recordDownload(material.id);
      if (identity.current !== owner) return;
      setMaterials(previous => previous.map(item => item.id === updated.id ? updated : item));
      if (sort === 'downloads') setRevision(value => value + 1);
    } catch {
      // The file has already been downloaded.
    }
  };

  return (
    <>
      <Navbar currentPage={pathname} variant="dashboard" onUserMenuClick={() => setUserMenuOpen(true)} onSettingsClick={() => setSettingsOpen(true)} />
      <main className="wellness-main share-page">
        <div className="container">
          <div className="wellness-hero">
            <h2>ShareED</h2>
            <p>A simple hub where students can upload, download, and share notes, reviewer sheets, and study materials with peers.</p>
          </div>
          {mine && <p>Your shared resources. <a href="/share-ed" onClick={event => { event.preventDefault(); setMine(false); setPage(1); window.history.replaceState({}, '', '/share-ed'); }}>Browse all resources</a></p>}
          {success && <p className="success-message" role="status">{success}</p>}
          <section className="search-quick-access-section" aria-label="Resource search controls">
            <div className="wellness-card">
              <div className="card-header"><h3>Resource search</h3><div className="share-upload-action"><button type="button" className="btn btn--primary btn--sm" aria-label="Upload resource" onClick={() => { if (!isLoggedIn) { setLoginRequiredOpen(true); return; } setUploadOpen(true); setSuccess(''); }}><i className="fas fa-upload" /> Upload</button></div></div>
              <div className="card-body">
                <form className="search-bar-container" onSubmit={event => { event.preventDefault(); setDebouncedSearch(search.trim()); setPage(1); }}>
                  <input type="search" enterKeyHint="search" aria-label="Search study materials" className="search-input" placeholder="Keyword or course" value={search} onChange={event => setSearch(event.target.value)} />
                  <button type="submit" className="search-btn" aria-label="Search">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" />
                    </svg>
                  </button>
                </form>
                <div className="filter-container">
                  <ShareError message={subjectError} onRetry={() => setSubjectRevision(value => value + 1)} />
                  <div className="filter-group"><label htmlFor="subjectFilter">Subject/Course</label>
                    <select id="subjectFilter" className="filter-select" value={subject} onChange={event => { setSubject(event.target.value); setPage(1); }}>
                      <option value="">All Subjects</option>{subjects.map(value => <option key={value}>{value}</option>)}
                    </select>
                  </div>
                  <div className="filter-group"><label htmlFor="resourceTypeFilter">Resource Type</label>
                    <select id="resourceTypeFilter" className="filter-select" value={type} onChange={event => { setType(event.target.value); setPage(1); }}>
                      <option value="">All Types</option><option value="document">Documents</option><option value="presentation">Presentations</option><option value="image">Images</option>
                    </select>
                  </div>
                  <div className="filter-group"><label htmlFor="fileFormatFilter">File Format</label>
                    <select id="fileFormatFilter" className="filter-select" value={format} onChange={event => { setFormat(event.target.value); setPage(1); }}>
                      <option value="">All Formats</option>{formats.map(value => <option key={value} value={value}>{value === 'jpeg' ? 'JPG / JPEG' : value.toUpperCase()}</option>)}
                    </select>
                  </div>
                  <div className="filter-group"><label htmlFor="resourceSort">Sort by</label><select id="resourceSort" className="filter-select" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="downloads">Most downloaded</option></select></div>
                </div>
              </div>
            </div>
          </section>
          <section className="search-quick-access-section" aria-label="Resource search results">
            <div className="wellness-card">
              <div className="card-header"><div className="card-icon"><i className="fas fa-book" /></div><h3>Study materials</h3></div>
              <div className="card-body">
                <div className="resources-carousel" aria-busy={loading || isLoading}>
                  {(isLoading || (isLoggedIn && loading)) && <LoadingLogo label="Loading study materials" />}
                  <ShareError message={listError} onRetry={() => setRevision(value => value + 1)} />
                  {!isLoading && !isLoggedIn && <p className="share-library-status">Sign in to browse and share study materials. <a href="/login">Log in</a></p>}
                  {!loading && isLoggedIn && !listError && materials.length === 0 && <p className="share-library-status" role="status">{debouncedSearch || subject || type || format ? 'No materials match your filters.' : 'No study materials have been shared yet.'}</p>}
                  {!loading && isLoggedIn && materials.length > 0 && <div className="resources-grid">
                    {materials.map(material => <article className="resource-card" key={material.id}>
                      <div className="resource-preview"><i className={resourceIcon(material)} aria-hidden="true" /></div>
                      <div className="resource-info">
                        <h4 className="resource-title">{material.title}</h4>
                        <p className="resource-uploader">Uploaded by: {material.is_anonymous ? 'Anonymous Student' : material.uploader_name || 'Community member'}</p>
                        <div className="resource-meta"><span>{material.subject}</span><span>{getMaterialExtension(material).toUpperCase() || 'File'}</span><span><i className="fas fa-download" /> {material.download_count}</span></div>
                        <div className="resource-actions">
                          <button type="button" className="download-btn" onClick={() => download(material)}><i className="fas fa-download" /> Download</button>
                          <button type="button" className="preview-btn" onClick={() => { setPreviewFile(null); setPreview(material); }}><i className="fas fa-eye" /> Preview</button>
                        </div>
                        {downloadError?.id === material.id && (
                          <ShareError message={downloadError.message} onRetry={() => download(material)} />
                        )}
                      </div>
                    </article>)}
                  </div>}
                  {isLoggedIn && !listError && (hasMore || page > 1) && <Pagination
                    label="Study material pages"
                    previousDisabled={loading || page === 1}
                    nextDisabled={loading || !hasMore}
                    onPrevious={() => setPage(value => value - 1)}
                    onNext={() => setPage(value => value + 1)}
                  >
                    Page {page} &middot; {total} {total === 1 ? 'resource' : 'resources'}
                  </Pagination>}
                </div>
              </div>
            </div>
          </section>

        </div>
      </main>
      <Footer />
      {uploadOpen && <div className="modal share-upload-modal" style={{ display: 'flex' }} onClick={closeUpload}>
        <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="share-upload-title" tabIndex={-1} ref={uploadDialog} onKeyDown={modalKeys} onClick={event => event.stopPropagation()}>
          <section className="upload-section"><button type="button" className="close-button" aria-label="Close upload" disabled={uploading} onClick={closeUpload}>&times;</button>
            <div className="wellness-card">
              <div className="card-header"><div className="card-icon"><i className="fas fa-upload" /></div><h3 id="share-upload-title">Upload Study Material</h3></div>
              <div className="card-body">
                <form className="upload-form" onSubmit={handleUpload}>
                  <fieldset disabled={uploading} style={{ border: 0, padding: 0, display: 'contents' }}>
                    <div className="form-group"><label htmlFor="resourceTitle">Title</label><input id="resourceTitle" name="title" className="upload-input" required maxLength={200} placeholder="e.g., CCC121 Midterm Reviewer - Data Structures" /></div>
                    <div className="form-group"><label htmlFor="subjectCode">Subject / Course Code</label><input id="subjectCode" name="subject" className="upload-input" required maxLength={100} placeholder="e.g., CCC121" /></div>
                    <div className="form-group"><label htmlFor="resourceDescription">Description (Optional)</label><textarea id="resourceDescription" name="description" className="upload-input" rows={3} maxLength={10000} placeholder="Describe your notes, reviewer, or study material" /></div>
                    <div className="form-group">
                      <label htmlFor="resourceFile">File Upload</label>
                      <div className="file-upload-area" role="button" tabIndex={0} onClick={() => !uploading && fileInputRef.current?.click()} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!uploading) fileInputRef.current?.click(); } }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!uploading) selectFile(event.dataTransfer.files[0]); }}>
                        <input ref={fileInputRef} type="file" id="resourceFile" name="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg" style={{ display: 'none' }} onClick={event => event.stopPropagation()} onChange={event => selectFile(event.target.files[0])} />
                        <div className="file-upload-label"><i className="fas fa-cloud-upload-alt" /><p>{selectedFile ? selectedFile.name : 'Drag and drop a file here or click to browse'}</p><span className="file-types">PDF, Word, PowerPoint, PNG or JPEG — up to 25 MB</span></div>
                      </div>
                    </div>
                    <div className="form-group"><label className="anonymity-toggle"><input type="checkbox" name="is_anonymous" /><span className="toggle-slider" /><span className="toggle-text">Upload anonymously</span></label><p className="anonymity-note">Your identity will be hidden from other students.</p></div>
                    <ShareError message={uploadError} />
                    {success && <p className="success-message" role="status">{success}</p>}
                    <button type="submit" className="submit-btn"><i className="fas fa-upload" /> {uploading ? 'Uploading...' : 'Upload Resource'}</button>
                  </fieldset>
                  <p className="data-policy-statement"><i className="fas fa-shield-alt" /> Share only materials you have permission to distribute and follow your school's academic guidelines.</p>
                </form>
              </div>
            </div>
          </section>
        </div>
      </div>}
      {preview && (
        <ConfirmationDialog
          open
          title={preview.title}
          onCancel={() => setPreview(null)}
          hideActions
          dialogRole="dialog"
          className="share-preview-dialog"
        >
          {preview.description && <p>{preview.description}</p>}
          {!canPreview(preview) ? <p>Preview is unavailable for this format. Download the file to open it.</p>
            : previewFile?.error ? (
              <ShareError message={previewFile.error} onRetry={() => {
                setPreviewFile(null);
                setPreviewRevision(value => value + 1);
              }} />
            )
            : !previewFile?.url ? <p role="status">Loading preview…</p>
            : preview.file_type === 'application/pdf' ? <div className="preview-container"><iframe src={previewFile.url} title={preview.title} /></div>
            : <img src={previewFile.url} alt={preview.title} style={{ maxWidth: '100%', maxHeight: '60vh' }} onError={() => setPreviewFile({ error: 'Unable to display this image. Try downloading it.' })} />}
          {downloadError?.id === preview.id && (
            <ShareError message={downloadError.message} onRetry={() => download(preview)} />
          )}
          <div className="voiceed-actions">
            <button type="button" className="btn btn--secondary" onClick={() => setPreview(null)}>Close</button>
            <button type="button" className="btn btn--primary" onClick={() => download(preview)}>Download</button>
          </div>
        </ConfirmationDialog>
      )}
    </>
  );
}
