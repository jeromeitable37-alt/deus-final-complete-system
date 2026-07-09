'use client';

import { useEffect, useMemo, useState } from 'react';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, googleProvider, db, storage, adminEmails, firebaseConfigured } from '../lib/firebase';

const defaultSite = {
  clanName: 'DEUS ESPORTS',
  shortName: 'DEUS',
  tagline: 'We remain. We always conquer.',
  heroTitle: 'DEUS ESPORTS CODM CLAN',
  heroSubtitle: 'Official website of DEUS Esports, a Call of Duty Mobile clan built for teamwork, discipline, and competitive growth.',
  about: 'DEUS Esports is a Call of Duty Mobile clan focused on communication, improvement, discipline, competitive gameplay, and respect for every member.',
  requirements: 'Active CODM player, respectful attitude, teamwork, willingness to join practice, scrims, clan activities, and represent DEUS properly.',
  primaryColor: '#e50914',
  secondaryColor: '#ff3131',
  backgroundColor: '#07070a',
  logoUrl: '/deus-logo-real.jpg',
  heroImageUrl: '/deus-hero.svg',
  bannerImageUrl: '/deus-hero.svg',
  defaultAvatarUrl: '/default-avatar.svg',
  facebookUrl: 'https://facebook.com/',
  discordUrl: 'https://discord.com/',
  tiktokUrl: '',
  youtubeUrl: ''
};

const adminMenu = [
  ['overview', 'Overview', '📊'],
  ['site', 'Website Editor', '🎨'],
  ['media', 'Media & Photos', '🖼️'],
  ['announcements', 'Announcements', '📢'],
  ['matches', 'Matches', '🎮'],
  ['gallery', 'Gallery', '🖼️'],
  ['squads', 'Squads', '⚔️'],
  ['applications', 'Tryout Forms', '📝'],
  ['messages', 'Messages', '💬'],
  ['members', 'Members', '👥'],
  ['profile', 'My Profile', '👤']
];

const memberMenu = [
  ['overview', 'Overview', '📊'],
  ['profile', 'My Profile', '👤'],
  ['announcements', 'Announcements', '📢'],
  ['matches', 'Matches', '🎮'],
  ['gallery', 'Gallery', '🖼️'],
  ['squads', 'Squads', '⚔️'],
  ['apply', 'Tryout Form', '📝'],
  ['messages', 'Messages', '💬'],
  ['roster', 'Clan Roster', '👥']
];

function safeDocs(snapshot) {
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export default function App() {
  const [mounted, setMounted] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [route, setRoute] = useState('home');
  const [activePanel, setActivePanel] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [site, setSite] = useState(defaultSite);
  const [members, setMembers] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [matches, setMatches] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [squads, setSquads] = useState([]);
  const [messages, setMessages] = useState([]);
  const [applications, setApplications] = useState([]);
  const [error, setError] = useState('');

  const isAdmin = profile?.role === 'admin';
  const isActive = profile?.status === 'active' || isAdmin;
  const visibleMembers = useMemo(() => members.filter((m) => m.role !== 'admin' && m.status !== 'banned'), [members]);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted || !firebaseConfigured || !auth) return;
    let unsubscribeProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (unsubscribeProfile) unsubscribeProfile();
        if (!firebaseUser) {
          setUser(null);
          setProfile(null);
          setAuthReady(true);
          return;
        }
        setUser(firebaseUser);
        await ensureProfile(firebaseUser);
        unsubscribeProfile = onSnapshot(doc(db, 'users', firebaseUser.uid), (snapshot) => {
          setProfile(snapshot.exists() ? snapshot.data() : null);
          setAuthReady(true);
        });
      } catch (err) {
        setError(err.message || 'Unable to load user account.');
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, [mounted]);

  useEffect(() => {
    if (!mounted || !firebaseConfigured || !db) return;
    const unsubSite = onSnapshot(doc(db, 'site', 'main'), (snapshot) => {
      if (snapshot.exists()) setSite({ ...defaultSite, ...snapshot.data() });
    });
    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => setMembers(safeDocs(snapshot)));
    const unsubAnnouncements = onSnapshot(query(collection(db, 'announcements'), orderBy('createdAt', 'desc')), (snapshot) => setAnnouncements(safeDocs(snapshot)));
    const unsubMatches = onSnapshot(query(collection(db, 'matches'), orderBy('date', 'asc')), (snapshot) => setMatches(safeDocs(snapshot)));
    const unsubGallery = onSnapshot(query(collection(db, 'gallery'), orderBy('createdAt', 'desc')), (snapshot) => setGallery(safeDocs(snapshot)));
    const unsubSquads = onSnapshot(query(collection(db, 'squads'), orderBy('createdAt', 'desc')), (snapshot) => setSquads(safeDocs(snapshot)));
    return () => {
      unsubSite(); unsubUsers(); unsubAnnouncements(); unsubMatches(); unsubGallery(); unsubSquads();
    };
  }, [mounted]);

  useEffect(() => {
    if (!mounted || !firebaseConfigured || !db || !user || !profile) return;
    const unsubMessages = onSnapshot(query(collection(db, 'messages'), orderBy('createdAt', 'asc')), (snapshot) => setMessages(safeDocs(snapshot)));
    const appQuery = isAdmin
      ? query(collection(db, 'applications'), orderBy('createdAt', 'desc'))
      : query(collection(db, 'applications'), where('uid', '==', user.uid), orderBy('createdAt', 'desc'));
    const unsubApplications = onSnapshot(appQuery, (snapshot) => setApplications(safeDocs(snapshot)));
    return () => { unsubMessages(); unsubApplications(); };
  }, [mounted, user, profile, isAdmin]);

  async function ensureProfile(firebaseUser) {
    const profileRef = doc(db, 'users', firebaseUser.uid);
    const profileSnapshot = await getDoc(profileRef);
    const configuredAdmins = adminEmails();
    const configuredAdmin = configuredAdmins.includes((firebaseUser.email || '').toLowerCase());

    if (!profileSnapshot.exists()) {
      await setDoc(profileRef, {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: firebaseUser.displayName || 'DEUS Member',
        photoURL: firebaseUser.photoURL || defaultSite.defaultAvatarUrl,
        ign: '',
        gameRole: 'Flex',
        rank: '',
        bio: '',
        role: configuredAdmin ? 'admin' : 'member',
        status: configuredAdmin ? 'active' : 'pending',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } else if (configuredAdmin && profileSnapshot.data().role !== 'admin') {
      await updateDoc(profileRef, { role: 'admin', status: 'active', updatedAt: serverTimestamp() });
    }
  }

  async function login() {
    if (!firebaseConfigured || !auth || !googleProvider) {
      alert('Firebase is not configured. Please check .env.local and Vercel Environment Variables.');
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      setRoute('app');
      setActivePanel('overview');
    } catch (err) {
      alert('Login failed. If you opened this inside Messenger/Facebook browser, open the website in Chrome or Safari. Error: ' + (err.message || err.code));
    }
  }

  async function logout() {
    await signOut(auth);
    setRoute('home');
    setActivePanel('overview');
  }

  if (!mounted) return <Loading site={defaultSite} text="Loading DEUS System..." />;
  if (!firebaseConfigured) return <SetupMissing />;
  if (!authReady) return <Loading site={site} text="Connecting to Firebase..." />;

  const themeVars = {
    '--primary': site.primaryColor || defaultSite.primaryColor,
    '--primary2': site.secondaryColor || defaultSite.secondaryColor,
    '--pageBg': site.backgroundColor || defaultSite.backgroundColor
  };

  return (
    <div style={themeVars}>
      <InAppBrowserWarning />
      {error && <div className="top-alert error">{error}</div>}
      {route === 'app' && user ? (
        <AppShell
          user={user}
          profile={profile}
          site={site}
          setSite={setSite}
          members={members}
          visibleMembers={visibleMembers}
          announcements={announcements}
          matches={matches}
          gallery={gallery}
          squads={squads}
          messages={messages}
          applications={applications}
          isAdmin={isAdmin}
          isActive={isActive}
          activePanel={activePanel}
          setActivePanel={setActivePanel}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          logout={logout}
          goHome={() => setRoute('home')}
        />
      ) : (
        <PublicSite
          site={site}
          members={visibleMembers}
          announcements={announcements}
          matches={matches}
          gallery={gallery}
          squads={squads}
          login={login}
          user={user}
          openApp={(panel = 'overview') => { setRoute('app'); setActivePanel(panel); }}
        />
      )}
    </div>
  );
}

function Loading({ site, text }) {
  return <main className="loading-screen"><div className="loading-card"><img src={site.logoUrl} alt="DEUS" /><h1>{text}</h1><p>Please wait...</p></div></main>;
}

function SetupMissing() {
  return (
    <main className="loading-screen">
      <div className="loading-card setup-card">
        <img src="/deus-logo.svg" alt="DEUS" />
        <h1>Firebase setup needed</h1>
        <p>Rename .env.example to .env.local locally, paste your Firebase config, and add the same values to Vercel Environment Variables.</p>
        <pre>{`NEXT_PUBLIC_FIREBASE_API_KEY=AIza...\nNEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com\nNEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project\nNEXT_PUBLIC_ADMIN_EMAILS=jerometable37@gmail.com`}</pre>
      </div>
    </main>
  );
}

function InAppBrowserWarning() {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent || '';
    setShow(/FBAN|FBAV|Instagram|Messenger|Line|TikTok|Twitter|Snapchat/i.test(ua));
  }, []);
  if (!show) return null;
  async function copyLink() {
    await navigator.clipboard.writeText(window.location.origin);
    setCopied(true);
  }
  return (
    <div className="browser-warning">
      <strong>Google Login may not work inside Messenger/Facebook/Instagram browser.</strong>
      <span>Copy the website link, open Safari or Chrome manually, then login again.</span>
      <button onClick={copyLink}>{copied ? 'Copied' : 'Copy Website Link'}</button>
    </div>
  );
}

function PublicSite({ site, members, announcements, matches, gallery, squads, login, user, openApp }) {
  return (
    <>
      <header className="public-header"><div className="container public-nav">
        <button className="brand-button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><img src={site.logoUrl} alt="logo" /><div><strong>{site.clanName}</strong><span>CODM Clan Website</span></div></button>
        <nav className="public-links"><a href="#about">About</a><a href="#roster">Roster</a><a href="#matches">Matches</a><a href="#gallery">Gallery</a><a href="#join">Join</a></nav>
        {user ? <button className="btn" onClick={() => openApp('overview')}>Open Dashboard</button> : <button className="btn" onClick={login}>Login with Google</button>}
      </div></header>
      <main>
        <section className="public-hero"><div className="container hero-grid"><div><span className="badge">Official DEUS Clan Portal</span><h1>{site.heroTitle}</h1><p className="muted hero-subtitle">{site.heroSubtitle}</p><div className="button-row">{user ? <button className="btn" onClick={() => openApp('overview')}>Open Dashboard</button> : <button className="btn" onClick={login}>Login with Google</button>}<a className="btn secondary" href="#join">Apply / Join</a></div><div className="stats-grid"><StatCard value={members.length} label="Members" /><StatCard value={matches.length} label="Matches" /><StatCard value={squads.length} label="Squads" /><StatCard value="CODM" label="Game" /></div></div><div className="hero-media card"><img src={site.heroImageUrl} alt="hero" /><div className="hero-float"><h3>{site.clanName}</h3><p>{site.tagline}</p></div></div></div></section>
        <PublicSection id="about" badge="About" title="Built like a modern clan system." text={site.about}><div className="grid-3"><InfoCard title="Google Login" text="Members sign in using Gmail through Firebase Authentication." /><InfoCard title="Role-Based Access" text="Admins and members have different dashboards and functions." /><InfoCard title="Complete Management" text="Admin can manage media, announcements, matches, gallery, squads, applications, and members." /></div></PublicSection>
        <PublicSection id="announcements" badge="Announcements" title="Latest clan updates"><div className="grid-3">{announcements.length ? announcements.slice(0, 6).map((item) => <AnnouncementCard key={item.id} item={item} />) : <InfoCard title="No announcements yet" text="Admin can add announcements in the dashboard." />}</div></PublicSection>
        <PublicSection id="roster" badge="Roster" title="Member profiles"><div className="grid-4">{members.length ? members.slice(0, 8).map((member) => <MemberCard key={member.id} member={member} site={site} />) : <InfoCard title="No members yet" text="Login to become a member." />}</div></PublicSection>
        <PublicSection id="matches" badge="Matches" title="Scrims, tryouts, and schedules"><div className="grid-3">{matches.length ? matches.map((match) => <MatchCard key={match.id} match={match} />) : <InfoCard title="No schedule yet" text="Admin can add scrims and clan schedules." />}</div></PublicSection>
        <PublicSection id="squads" badge="Squads" title="Clan teams and groups"><div className="grid-3">{squads.length ? squads.map((squad) => <SquadCard key={squad.id} squad={squad} />) : <InfoCard title="No squads yet" text="Admin can add Main, Casuals, Unbound, or other squads." />}</div></PublicSection>
        <PublicSection id="gallery" badge="Gallery" title="Clan photos"><div className="gallery-grid">{gallery.length ? gallery.map((item) => <GalleryCard key={item.id} item={item} />) : <InfoCard title="No gallery yet" text="Admin can add clan photos or banners." />}</div></PublicSection>
        <section className="section" id="join"><div className="container"><div className="join-card card"><span className="badge">Join DEUS</span><h2>Ready to represent the clan?</h2><p className="muted">{site.requirements}</p><div className="button-row">{user ? <button className="btn" onClick={() => openApp('apply')}>Open Tryout Form</button> : <button className="btn" onClick={login}>Login and Apply</button>}{site.facebookUrl && <a className="btn secondary" href={site.facebookUrl} target="_blank">Facebook</a>}{site.discordUrl && <a className="btn secondary" href={site.discordUrl} target="_blank">Discord</a>}</div></div></div></section>
      </main>
      <footer className="footer"><div className="container">© {new Date().getFullYear()} {site.clanName}. {site.tagline}</div></footer>
    </>
  );
}

function PublicSection({ id, badge, title, text, children }) {
  return <section className="section" id={id}><div className="container"><SectionTitle badge={badge} title={title} text={text} />{children}</div></section>;
}

function AppShell(props) {
  const { user, profile, site, isAdmin, activePanel, setActivePanel, sidebarOpen, setSidebarOpen, logout, goHome } = props;
  if (!profile) return <Loading site={site} text="Loading your profile..." />;
  const menu = isAdmin ? adminMenu : memberMenu;
  function openPanel(panel) { setActivePanel(panel); setSidebarOpen(false); }
  return (
    <main className="app-layout">
      <aside className={sidebarOpen ? 'side-panel open' : 'side-panel'}>
        <div className="side-brand"><img src={site.logoUrl} alt="logo" /><div><strong>{site.shortName}</strong><span>{isAdmin ? 'Admin Control' : 'Member Portal'}</span></div></div>
        <div className="side-user card"><img src={profile.photoURL || site.defaultAvatarUrl} alt="profile" /><div><strong>{profile.ign || profile.displayName}</strong><span>{profile.email}</span><small className={isAdmin ? 'role admin-role' : 'role'}>{isAdmin ? 'Admin' : profile.status || 'member'}</small></div></div>
        <div className="side-menu">{menu.map(([id, label, icon]) => <button key={id} className={activePanel === id ? 'side-link active' : 'side-link'} onClick={() => openPanel(id)}><span>{icon}</span>{label}</button>)}</div>
        <div className="side-bottom"><button className="side-link" onClick={goHome}><span>🌐</span>View Website</button><button className="side-link danger" onClick={logout}><span>🚪</span>Logout</button></div>
      </aside>
      <section className="app-main"><header className="app-topbar"><div><button className="mobile-menu" onClick={() => setSidebarOpen(true)}>☰</button><span className="badge">{isAdmin ? 'Admin Side' : 'Member Side'}</span><h1>{getPanelTitle(activePanel, isAdmin)}</h1><p className="muted">{getPanelSubtitle(activePanel, isAdmin)}</p></div><div className="top-actions"><button className="btn secondary" onClick={goHome}>Public Site</button><button className="btn" onClick={() => openPanel('profile')}>My Profile</button></div></header><div className="panel-content"><PanelRouter {...props} /></div></section>
      {sidebarOpen && <button className="side-overlay" onClick={() => setSidebarOpen(false)} />}
    </main>
  );
}

function PanelRouter(props) {
  const { activePanel, isAdmin, isActive, user, profile, site, setSite, members, visibleMembers, announcements, matches, gallery, squads, messages, applications } = props;
  if (activePanel === 'overview') return <OverviewPanel {...props} />;
  if (activePanel === 'profile') return <ProfilePanel user={user} profile={profile} site={site} />;
  if (activePanel === 'messages') return <MessagesPanel user={user} profile={profile} messages={messages} isAdmin={isAdmin} isActive={isActive} site={site} />;
  if (activePanel === 'announcements') return isAdmin ? <CrudPanel type="announcements" items={announcements} title="Announcement" fields={[['title','Title'],['body','Body','textarea']]} /> : <ReadOnlyList type="announcement" items={announcements} emptyTitle="No announcements yet" />;
  if (activePanel === 'matches') return isAdmin ? <CrudPanel type="matches" items={matches} title="Match" fields={[['title','Match Title'],['date','Date','date'],['time','Time','time'],['description','Description','textarea']]} /> : <ReadOnlyList type="match" items={matches} emptyTitle="No matches yet" />;
  if (activePanel === 'gallery') return isAdmin ? <GalleryAdminPanel gallery={gallery} /> : <GalleryPanel gallery={gallery} />;
  if (activePanel === 'squads') return isAdmin ? <SquadAdminPanel squads={squads} /> : <SquadPanel squads={squads} />;
  if (activePanel === 'apply') return <ApplicationPanel user={user} profile={profile} applications={applications} />;
  if (activePanel === 'applications' && isAdmin) return <ApplicationsAdminPanel applications={applications} />;
  if (activePanel === 'members' && isAdmin) return <MembersAdminPanel members={members} />;
  if (activePanel === 'site' && isAdmin) return <SiteEditorPanel site={site} setSite={setSite} />;
  if (activePanel === 'media' && isAdmin) return <MediaPanel site={site} setSite={setSite} />;
  if (activePanel === 'roster') return <RosterPanel members={visibleMembers} site={site} />;
  return <OverviewPanel {...props} />;
}

function OverviewPanel({ isAdmin, isActive, members, announcements, matches, gallery, squads, applications, site }) {
  return <div className="panel-stack"><div className="stats-grid"><StatCard value={members.length} label="Members" /><StatCard value={announcements.length} label="Updates" /><StatCard value={matches.length} label="Matches" /><StatCard value={gallery.length} label="Photos" /></div>{!isAdmin && !isActive && <div className="top-alert"><strong>Your account is pending approval.</strong> You can edit your profile and submit tryout form. Admin must activate your account before chat.</div>}<div className="grid-2"><div className="card panel-card"><span className="badge">Website Preview</span><h2>{site.clanName}</h2><p className="muted">{site.tagline}</p><img className="wide-preview" src={site.bannerImageUrl || site.heroImageUrl} alt="preview" /></div><div className="card panel-card"><span className="badge">System Status</span><h2>{isAdmin ? 'Admin Capabilities' : 'Member Access'}</h2><div className="quick-list"><p>Members: {members.length}</p><p>Applications: {applications.length}</p><p>Squads: {squads.length}</p><p>Access: {isAdmin ? 'Admin' : isActive ? 'Active Member' : 'Pending Member'}</p></div></div></div></div>;
}

function ProfilePanel({ user, profile, site }) {
  const [form, setForm] = useState({ displayName: '', ign: '', gameRole: 'Flex', rank: '', bio: '', photoURL: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => setForm({ displayName: profile?.displayName || '', ign: profile?.ign || '', gameRole: profile?.gameRole || 'Flex', rank: profile?.rank || '', bio: profile?.bio || '', photoURL: profile?.photoURL || site.defaultAvatarUrl }), [profile, site.defaultAvatarUrl]);
  async function save(e) { e.preventDefault(); setSaving(true); await updateDoc(doc(db, 'users', user.uid), { ...form, updatedAt: serverTimestamp() }); setSaving(false); alert('Profile updated.'); }
  async function upload(e) { const file = e.target.files?.[0]; if (!file) return; setSaving(true); try { const fileRef = ref(storage, `profiles/${user.uid}/${Date.now()}-${file.name}`); await uploadBytes(fileRef, file); const url = await getDownloadURL(fileRef); setForm((f) => ({ ...f, photoURL: url })); await updateDoc(doc(db, 'users', user.uid), { photoURL: url, updatedAt: serverTimestamp() }); } catch (err) { alert('Upload failed. You can paste an image URL instead.'); } setSaving(false); }
  return <form className="card panel-card" onSubmit={save}><span className="badge">My Profile</span><div className="profile-editor-head"><img src={form.photoURL || site.defaultAvatarUrl} alt="profile" /><div><h2>{form.ign || form.displayName || 'DEUS Member'}</h2><p className="muted">{profile.email}</p><span className={profile.role === 'admin' ? 'pill admin' : 'pill'}>{profile.role} • {profile.status || 'pending'}</span></div></div><div className="form-grid"><Field label="Display Name" value={form.displayName} onChange={(v) => setForm({ ...form, displayName: v })} /><Field label="CODM IGN" value={form.ign} onChange={(v) => setForm({ ...form, ign: v })} /><div className="field"><label>Game Role</label><select value={form.gameRole} onChange={(e) => setForm({ ...form, gameRole: e.target.value })}><option>Slayer</option><option>Objective</option><option>Sniper</option><option>Support</option><option>Flex</option><option>Leader</option></select></div><Field label="Rank" value={form.rank} onChange={(v) => setForm({ ...form, rank: v })} /></div><Field label="Profile Photo URL" value={form.photoURL} onChange={(v) => setForm({ ...form, photoURL: v })} /><div className="field"><label>Upload Profile Photo</label><input type="file" accept="image/*" onChange={upload} /></div><div className="field"><label>Bio</label><textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div><button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save Profile'}</button></form>;
}

function SiteEditorPanel({ site, setSite }) {
  const [saving, setSaving] = useState(false);
  async function save(e) { e.preventDefault(); setSaving(true); await setDoc(doc(db, 'site', 'main'), { ...site, updatedAt: serverTimestamp() }, { merge: true }); setSaving(false); alert('Website updated.'); }
  return <form className="card panel-card" onSubmit={save}><span className="badge">Admin Only</span><h2>Website Template Editor</h2><div className="form-grid"><Field label="Clan Name" value={site.clanName} onChange={(v) => setSite({ ...site, clanName: v })} /><Field label="Short Name" value={site.shortName} onChange={(v) => setSite({ ...site, shortName: v })} /><Field label="Tagline" value={site.tagline} onChange={(v) => setSite({ ...site, tagline: v })} /><Field label="Hero Title" value={site.heroTitle} onChange={(v) => setSite({ ...site, heroTitle: v })} /><ColorField label="Primary Color" value={site.primaryColor} onChange={(v) => setSite({ ...site, primaryColor: v })} /><ColorField label="Secondary Color" value={site.secondaryColor} onChange={(v) => setSite({ ...site, secondaryColor: v })} /><ColorField label="Background Color" value={site.backgroundColor} onChange={(v) => setSite({ ...site, backgroundColor: v })} /><Field label="Facebook Link" value={site.facebookUrl} onChange={(v) => setSite({ ...site, facebookUrl: v })} /><Field label="Discord Link" value={site.discordUrl} onChange={(v) => setSite({ ...site, discordUrl: v })} /><Field label="TikTok Link" value={site.tiktokUrl} onChange={(v) => setSite({ ...site, tiktokUrl: v })} /></div><TextAreaField label="Hero Subtitle" value={site.heroSubtitle} onChange={(v) => setSite({ ...site, heroSubtitle: v })} /><TextAreaField label="About" value={site.about} onChange={(v) => setSite({ ...site, about: v })} /><TextAreaField label="Requirements" value={site.requirements} onChange={(v) => setSite({ ...site, requirements: v })} /><button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save Website Changes'}</button></form>;
}

function MediaPanel({ site, setSite }) {
  const [saving, setSaving] = useState(false);
  async function save(e) { e.preventDefault(); setSaving(true); await setDoc(doc(db, 'site', 'main'), { logoUrl: site.logoUrl, heroImageUrl: site.heroImageUrl, bannerImageUrl: site.bannerImageUrl, defaultAvatarUrl: site.defaultAvatarUrl, updatedAt: serverTimestamp() }, { merge: true }); setSaving(false); alert('Media updated.'); }
  async function upload(e, field, prefix) { const file = e.target.files?.[0]; if (!file) return; setSaving(true); try { const fileRef = ref(storage, `site/${prefix}-${Date.now()}-${file.name}`); await uploadBytes(fileRef, file); const url = await getDownloadURL(fileRef); setSite({ ...site, [field]: url }); await setDoc(doc(db, 'site', 'main'), { [field]: url, updatedAt: serverTimestamp() }, { merge: true }); } catch (err) { alert('Upload failed. Paste image URL instead.'); } setSaving(false); }
  return <form className="card panel-card" onSubmit={save}><span className="badge">Admin Only</span><h2>Media & Photos Editor</h2><div className="media-grid"><MediaField title="Logo" value={site.logoUrl} onChange={(v) => setSite({ ...site, logoUrl: v })} onUpload={(e) => upload(e, 'logoUrl', 'logo')} /><MediaField title="Hero Cover" value={site.heroImageUrl} onChange={(v) => setSite({ ...site, heroImageUrl: v })} onUpload={(e) => upload(e, 'heroImageUrl', 'hero')} /><MediaField title="Dashboard Banner" value={site.bannerImageUrl} onChange={(v) => setSite({ ...site, bannerImageUrl: v })} onUpload={(e) => upload(e, 'bannerImageUrl', 'banner')} /><MediaField title="Default Avatar" value={site.defaultAvatarUrl} onChange={(v) => setSite({ ...site, defaultAvatarUrl: v })} onUpload={(e) => upload(e, 'defaultAvatarUrl', 'avatar')} /></div><button className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save Media Changes'}</button></form>;
}

function CrudPanel({ type, items, title, fields }) {
  const blank = Object.fromEntries(fields.map(([key]) => [key, '']));
  const [form, setForm] = useState(blank);
  async function addItem(e) { e.preventDefault(); if (!fields.every(([key]) => String(form[key] || '').trim())) return alert('Please complete all fields.'); await addDoc(collection(db, type), { ...form, createdAt: serverTimestamp(), createdAtText: new Date().toLocaleString() }); setForm(blank); }
  return <div className="grid-2"><form className="card panel-card" onSubmit={addItem}><span className="badge">Admin Only</span><h2>Add {title}</h2>{fields.map(([key, label, inputType]) => inputType === 'textarea' ? <TextAreaField key={key} label={label} value={form[key]} onChange={(v) => setForm({ ...form, [key]: v })} /> : <InputField key={key} label={label} type={inputType || 'text'} value={form[key]} onChange={(v) => setForm({ ...form, [key]: v })} />)}<button className="btn">Add {title}</button></form><div className="card panel-card"><h2>Existing {title}s</h2><div className="list-stack">{items.length ? items.map((item) => <div className="list-card" key={item.id}><h3>{item.title}</h3><p className="muted">{item.body || item.description || `${item.date || ''} ${item.time || ''}`}</p><button className="btn ghost" onClick={() => deleteDoc(doc(db, type, item.id))}>Delete</button></div>) : <p className="muted">No records yet.</p>}</div></div></div>;
}

function GalleryAdminPanel({ gallery }) {
  const [form, setForm] = useState({ title: '', imageUrl: '', description: '' });
  const [saving, setSaving] = useState(false);
  async function upload(e) { const file = e.target.files?.[0]; if (!file) return; setSaving(true); try { const fileRef = ref(storage, `gallery/${Date.now()}-${file.name}`); await uploadBytes(fileRef, file); const url = await getDownloadURL(fileRef); setForm((f) => ({ ...f, imageUrl: url })); } catch (err) { alert('Upload failed. Paste image URL instead.'); } setSaving(false); }
  async function add(e) { e.preventDefault(); if (!form.title || !form.imageUrl) return alert('Title and image are required.'); await addDoc(collection(db, 'gallery'), { ...form, createdAt: serverTimestamp() }); setForm({ title: '', imageUrl: '', description: '' }); }
  return <div className="grid-2"><form className="card panel-card" onSubmit={add}><span className="badge">Admin Only</span><h2>Add Gallery Photo</h2><Field label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} /><Field label="Image URL" value={form.imageUrl} onChange={(v) => setForm({ ...form, imageUrl: v })} /><div className="field"><label>Upload Photo</label><input type="file" accept="image/*" onChange={upload} /></div><TextAreaField label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} /><button className="btn" disabled={saving}>{saving ? 'Uploading...' : 'Add Photo'}</button></form><div className="gallery-grid">{gallery.map((item) => <div className="card gallery-card" key={item.id}><img src={item.imageUrl} alt={item.title} /><h3>{item.title}</h3><p className="muted">{item.description}</p><button className="btn ghost" onClick={() => deleteDoc(doc(db, 'gallery', item.id))}>Delete</button></div>)}</div></div>;
}

function SquadAdminPanel({ squads }) {
  const [form, setForm] = useState({ name: '', captain: '', description: '' });
  async function add(e) { e.preventDefault(); if (!form.name) return alert('Squad name required.'); await addDoc(collection(db, 'squads'), { ...form, createdAt: serverTimestamp() }); setForm({ name: '', captain: '', description: '' }); }
  return <div className="grid-2"><form className="card panel-card" onSubmit={add}><span className="badge">Admin Only</span><h2>Add Squad</h2><Field label="Squad Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} /><Field label="Captain" value={form.captain} onChange={(v) => setForm({ ...form, captain: v })} /><TextAreaField label="Description" value={form.description} onChange={(v) => setForm({ ...form, description: v })} /><button className="btn">Add Squad</button></form><div className="grid-1">{squads.map((squad) => <div className="card panel-card" key={squad.id}><h3>{squad.name}</h3><p className="muted">Captain: {squad.captain || 'Not set'}</p><p className="muted">{squad.description}</p><button className="btn ghost" onClick={() => deleteDoc(doc(db, 'squads', squad.id))}>Delete</button></div>)}</div></div>;
}

function ApplicationPanel({ user, profile, applications }) {
  const [form, setForm] = useState({ codmIgn: profile?.ign || '', rank: profile?.rank || '', role: profile?.gameRole || 'Flex', experience: '', reason: '' });
  async function submit(e) { e.preventDefault(); await addDoc(collection(db, 'applications'), { ...form, uid: user.uid, email: profile.email, displayName: profile.displayName, status: 'pending', createdAt: serverTimestamp(), createdAtText: new Date().toLocaleString() }); alert('Application submitted.'); setForm({ ...form, experience: '', reason: '' }); }
  return <div className="grid-2"><form className="card panel-card" onSubmit={submit}><span className="badge">Tryout Form</span><h2>Apply / Update Application</h2><Field label="CODM IGN" value={form.codmIgn} onChange={(v) => setForm({ ...form, codmIgn: v })} /><Field label="Rank" value={form.rank} onChange={(v) => setForm({ ...form, rank: v })} /><Field label="Preferred Role" value={form.role} onChange={(v) => setForm({ ...form, role: v })} /><TextAreaField label="Experience" value={form.experience} onChange={(v) => setForm({ ...form, experience: v })} /><TextAreaField label="Why do you want to join DEUS?" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} /><button className="btn">Submit Application</button></form><div className="card panel-card"><h2>My Applications</h2><div className="list-stack">{applications.length ? applications.map((app) => <ApplicationCard key={app.id} app={app} />) : <p className="muted">No application submitted yet.</p>}</div></div></div>;
}

function ApplicationsAdminPanel({ applications }) {
  async function setStatus(app, status) { await updateDoc(doc(db, 'applications', app.id), { status, updatedAt: serverTimestamp() }); }
  return <div className="card panel-card"><span className="badge">Admin Only</span><h2>Tryout Applications</h2><div className="list-stack">{applications.length ? applications.map((app) => <div className="list-card" key={app.id}><ApplicationCard app={app} /><div className="button-row"><button className="btn" onClick={() => setStatus(app, 'approved')}>Approve</button><button className="btn secondary" onClick={() => setStatus(app, 'rejected')}>Reject</button><button className="btn ghost" onClick={() => deleteDoc(doc(db, 'applications', app.id))}>Delete</button></div></div>) : <p className="muted">No applications yet.</p>}</div></div>;
}

function MembersAdminPanel({ members }) {
  async function updateMember(member, data) { await updateDoc(doc(db, 'users', member.id), { ...data, updatedAt: serverTimestamp() }); }
  return <div className="card panel-card"><span className="badge">Admin Only</span><h2>Member Management</h2><div className="table-wrap"><table className="modern-table"><thead><tr><th>Photo</th><th>Name / IGN</th><th>Email</th><th>Role</th><th>Status</th><th>Game Role</th><th>Actions</th></tr></thead><tbody>{members.map((m) => <tr key={m.id}><td><img className="table-avatar" src={m.photoURL || '/default-avatar.svg'} alt="" /></td><td>{m.ign || m.displayName}</td><td>{m.email}</td><td><span className={m.role === 'admin' ? 'pill admin' : 'pill'}>{m.role}</span></td><td><span className="pill">{m.status || 'pending'}</span></td><td>{m.gameRole || 'Flex'}</td><td><div className="table-actions"><button className="btn ghost" onClick={() => updateMember(m, { status: 'active' })}>Activate</button><button className="btn ghost" onClick={() => updateMember(m, { status: 'pending' })}>Pending</button><button className="btn ghost" onClick={() => updateMember(m, { status: 'banned' })}>Ban</button><button className="btn ghost" onClick={() => updateMember(m, { role: m.role === 'admin' ? 'member' : 'admin', status: 'active' })}>{m.role === 'admin' ? 'Make Member' : 'Make Admin'}</button></div></td></tr>)}</tbody></table></div></div>;
}

function MessagesPanel({ user, profile, messages, isAdmin, isActive, site }) {
  const [text, setText] = useState('');
  async function send(e) { e.preventDefault(); if (!isAdmin && !isActive) return alert('Your account must be activated by admin before sending messages.'); const clean = text.trim(); if (!clean) return; await addDoc(collection(db, 'messages'), { text: clean, uid: user.uid, email: profile.email, displayName: profile.ign || profile.displayName, photoURL: profile.photoURL || site.defaultAvatarUrl, role: profile.role, createdAt: serverTimestamp(), createdAtText: new Date().toLocaleString() }); setText(''); }
  async function remove(message) { if (!isAdmin && message.uid !== user.uid) return alert('You can delete only your own message.'); if (confirm('Delete this message?')) await deleteDoc(doc(db, 'messages', message.id)); }
  return <div className="message-layout"><div className="card panel-card message-board"><span className="badge">Clan Chat</span><h2>DEUS Messages</h2><p className="muted">Members can chat here. Admin can moderate/delete messages.</p><div className="message-list">{messages.length ? messages.map((m) => <div className={m.uid === user.uid ? 'message-bubble mine' : 'message-bubble'} key={m.id}><img src={m.photoURL || site.defaultAvatarUrl} alt="" /><div className="message-content"><div className="message-meta"><strong>{m.displayName}</strong><span className={m.role === 'admin' ? 'pill admin' : 'pill'}>{m.role}</span><small>{m.createdAtText || 'Just now'}</small></div><p>{m.text}</p>{(isAdmin || m.uid === user.uid) && <button className="message-delete" onClick={() => remove(m)}>Delete</button>}</div></div>) : <div className="empty-chat"><h3>No messages yet</h3><p className="muted">Start the clan chat.</p></div>}</div><form className="message-composer" onSubmit={send}><img src={profile.photoURL || site.defaultAvatarUrl} alt="" /><textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={isActive || isAdmin ? 'Type your message...' : 'Pending account. Wait for admin activation.'} /><button className="btn">Send</button></form></div><div className="card panel-card message-info"><span className="badge">Rules</span><h2>Chat Guidelines</h2><div className="quick-list"><p>Respect all members.</p><p>No spam or toxic messages.</p><p>Admin can delete any message.</p><p>Pending members must be activated before sending.</p></div></div></div>;
}

function RosterPanel({ members, site }) { return <div className="grid-4">{members.length ? members.map((m) => <MemberCard key={m.id} member={m} site={site} />) : <InfoCard title="No members yet" text="Members will appear after login." />}</div>; }
function GalleryPanel({ gallery }) { return <div className="gallery-grid">{gallery.length ? gallery.map((item) => <GalleryCard key={item.id} item={item} />) : <InfoCard title="No gallery yet" text="Wait for admin to add photos." />}</div>; }
function SquadPanel({ squads }) { return <div className="grid-3">{squads.length ? squads.map((squad) => <SquadCard key={squad.id} squad={squad} />) : <InfoCard title="No squads yet" text="Squads will be added soon." />}</div>; }
function ReadOnlyList({ type, items, emptyTitle }) { return <div className="grid-3">{items.length ? items.map((item) => type === 'match' ? <MatchCard key={item.id} match={item} /> : <AnnouncementCard key={item.id} item={item} />) : <InfoCard title={emptyTitle} text="Wait for admin updates." />}</div>; }

function Field({ label, value, onChange, placeholder }) { return <div className="field"><label>{label}</label><input value={value || ''} placeholder={placeholder || ''} onChange={(e) => onChange(e.target.value)} /></div>; }
function InputField({ label, value, onChange, type }) { return <div className="field"><label>{label}</label><input type={type} value={value || ''} onChange={(e) => onChange(e.target.value)} /></div>; }
function TextAreaField({ label, value, onChange }) { return <div className="field"><label>{label}</label><textarea value={value || ''} onChange={(e) => onChange(e.target.value)} /></div>; }
function ColorField({ label, value, onChange }) { return <div className="field"><label>{label}</label><input type="color" value={value || '#000000'} onChange={(e) => onChange(e.target.value)} /></div>; }
function MediaField({ title, value, onChange, onUpload }) { return <div className="media-card"><h3>{title}</h3><img src={value || '/default-avatar.svg'} alt={title} /><Field label="Image URL" value={value} onChange={onChange} /><div className="field"><label>Upload</label><input type="file" accept="image/*" onChange={onUpload} /></div></div>; }
function SectionTitle({ badge, title, text }) { return <div className="section-title"><span className="badge">{badge}</span><h2>{title}</h2>{text && <p className="muted">{text}</p>}</div>; }
function InfoCard({ title, text }) { return <div className="card info-card"><h3>{title}</h3><p className="muted">{text}</p></div>; }
function AnnouncementCard({ item }) { return <div className="card content-card"><span className="badge">{item.createdAtText || 'Update'}</span><h3>{item.title}</h3><p className="muted">{item.body}</p></div>; }
function MatchCard({ match }) { return <div className="card content-card"><span className="badge">{match.date || 'Schedule'}</span><h3>{match.title}</h3><p className="muted">{match.time}</p><p className="muted">{match.description}</p></div>; }
function GalleryCard({ item }) { return <div className="card gallery-card"><img src={item.imageUrl} alt={item.title} /><h3>{item.title}</h3><p className="muted">{item.description}</p></div>; }
function SquadCard({ squad }) { return <div className="card content-card"><span className="badge">Squad</span><h3>{squad.name}</h3><p className="muted">Captain: {squad.captain || 'Not set'}</p><p className="muted">{squad.description}</p></div>; }
function MemberCard({ member, site }) { return <div className="card member-card"><img src={member.photoURL || site.defaultAvatarUrl} alt="member" /><h3>{member.ign || member.displayName}</h3><p className="muted">{member.gameRole || 'Flex'} • {member.rank || 'Rank not set'}</p><span className="pill">{member.status || 'pending'}</span></div>; }
function StatCard({ value, label }) { return <div className="card stat-card"><strong>{value}</strong><span>{label}</span></div>; }
function ApplicationCard({ app }) { return <div><span className={app.status === 'approved' ? 'pill admin' : 'pill'}>{app.status || 'pending'}</span><h3>{app.codmIgn || app.displayName}</h3><p className="muted">{app.email}</p><p className="muted">Rank: {app.rank} • Role: {app.role}</p><p className="muted">Experience: {app.experience}</p><p className="muted">Reason: {app.reason}</p></div>; }

function getPanelTitle(panel, isAdmin) {
  const map = { overview: isAdmin ? 'Admin Overview' : 'Member Overview', profile: 'My Profile', site: 'Website Editor', media: 'Media & Photos', announcements: isAdmin ? 'Manage Announcements' : 'Clan Announcements', matches: isAdmin ? 'Manage Matches' : 'Match Schedule', gallery: isAdmin ? 'Manage Gallery' : 'Clan Gallery', squads: isAdmin ? 'Manage Squads' : 'Clan Squads', apply: 'Tryout Form', applications: 'Tryout Applications', messages: 'Messages', members: 'Member Management', roster: 'Clan Roster' };
  return map[panel] || 'Dashboard';
}
function getPanelSubtitle(panel, isAdmin) {
  const map = { overview: isAdmin ? 'Control the complete clan system.' : 'View your profile, clan updates, and member features.', profile: 'Update your IGN, rank, role, bio, and profile photo.', site: 'Edit website text, links, and colors.', media: 'Change logo, hero image, banner, and avatars.', announcements: isAdmin ? 'Create/delete clan announcements.' : 'Read the latest admin updates.', matches: isAdmin ? 'Create/delete match schedules.' : 'View upcoming scrims and schedules.', gallery: 'View or manage clan photos.', squads: 'View or manage clan squads.', apply: 'Submit your tryout application.', applications: 'Review and manage member applications.', messages: isAdmin ? 'Send and moderate clan messages.' : 'Chat with active clan members.', members: 'Manage roles and member status.', roster: 'View active clan members.' };
  return map[panel] || '';
}
