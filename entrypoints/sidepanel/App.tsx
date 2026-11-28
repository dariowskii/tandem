import { AlertTriangle, Crosshair, Download, GalleryVerticalEnd, History, Inbox, Lightbulb, MessageSquare, Repeat2, Settings, ThumbsUp, UserRound } from 'lucide-react';
import logoUrl from '@/assets/logo.svg';
import { useEffect, useMemo, useState } from 'react';
import { listPosts, type PostRecord } from '@/lib/db';
import { t } from '@/lib/i18n';
import { exportRecords } from '@/lib/export';
import { sendToBackground, type ContentMessage } from '@/lib/messaging';
import {
  autoscrollStateItem,
  dbVersionItem,
  PROVIDER_LABELS,
  profilesItem,
  secretsItem,
  selectorHealthItem,
  selectorOverridesItem,
  settingsItem,
  statusItem,
  type ProviderId,
} from '@/lib/settings';
import { btn, btnGhost, cx, openOptions, useActiveTab, useStorageItem } from '@/lib/ui';
import { ensureNativeMessaging } from '@/lib/ui';
import { CollectedList } from './components/CollectedList';
import { ContextBar } from './components/ContextBar';
import { Empty, SkeletonCard } from './components/Empty';
import { HistoryRow, ReactionRow, SuggestionCard } from './components/PostCard';
import { Setup } from './components/Setup';
import { countRelations, filterByRelation, RelationFilterBar, RelationsContext, type RelationFilter } from './components/relations';
import { normalizeProfile } from '@/lib/profiles';
import { StatusStrip, type PipelineState } from './components/StatusStrip';
import { Trainer } from './components/trainer/Trainer';
import { ProfileView } from './components/profile/ProfileView';
import { PastComments } from './components/profile/PastComments';
import { PostIdeas } from './components/profile/PostIdeas';
import { pastCommentsItem } from '@/lib/past-comments';
import { OutcomeCard } from './components/OutcomeCard';

type Tab = 'me' | 'collected' | 'proposals' | 'train' | 'history';
type ActionFilter = 'all' | 'comment' | 'repost' | 'react';
type HistoryFilter = 'all' | 'collected' | 'analyzed' | 'pending' | 'filtered' | 'error';

const TABS: { id: Tab; icon: typeof Inbox }[] = [
  { id: 'me', icon: UserRound },
  { id: 'collected', icon: Inbox },
  { id: 'proposals', icon: Lightbulb },
  { id: 'train', icon: GalleryVerticalEnd },
  { id: 'history', icon: History },
];
// Icona + numero: quattro segmenti stanno anche in 320px.
const ACTION_FILTERS: { id: ActionFilter; icon?: typeof Inbox }[] = [
  { id: 'all' },
  { id: 'comment', icon: MessageSquare },
  { id: 'repost', icon: Repeat2 },
  { id: 'react', icon: ThumbsUp },
];
const HISTORY_FILTERS: HistoryFilter[] = ['all', 'collected', 'analyzed', 'pending', 'filtered', 'error'];
const RISK_ACK_KEY = 'tandem:autoscroll-risk-ack';

async function sendToTab(tabId: number | undefined, msg: ContentMessage): Promise<boolean> {
  if (!tabId) return false;
  try {
    const res = (await browser.tabs.sendMessage(tabId, msg)) as { ok?: boolean } | undefined;
    return !!res?.ok;
  } catch {
    return false;
  }
}

function readAck(): boolean {
  try {
    return localStorage.getItem(RISK_ACK_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [settings, setSettings] = useStorageItem(settingsItem);
  const [profiles] = useStorageItem(profilesItem);
  const [status] = useStorageItem(statusItem);
  const [autoscrollState] = useStorageItem(autoscrollStateItem);
  const [secrets] = useStorageItem(secretsItem);
  const [health] = useStorageItem(selectorHealthItem);
  const [overrides] = useStorageItem(selectorOverridesItem);
  const [dbVersion] = useStorageItem(dbVersionItem);
  const [pastComments] = useStorageItem(pastCommentsItem);
  const pastNew = Object.values(pastComments ?? {}).filter((p) => p.status === 'new').length;
  const tab = useActiveTab();
  const [records, setRecords] = useState<PostRecord[]>([]);
  const [view, setView] = useState<Tab | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [showBelow, setShowBelow] = useState(false);
  const [relationFilter, setRelationFilter] = useState<RelationFilter>('all');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [confirmRisk, setConfirmRisk] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    void listPosts().then(setRecords);
  }, [dbVersion]);

  const rawProfile = profiles?.find((p) => p.id === settings?.activeProfileId) ?? profiles?.[0];
  const profile = useMemo(() => (rawProfile ? normalizeProfile(rawProfile) : undefined), [rawProfile]);
  const relations = profile?.relations ?? normalizeProfile({}).relations;
  const minRelevance = profile?.minRelevance ?? 0;

  const lists = useMemo(() => {
    const open = records
      .filter((r) => r.state === 'analyzed' && r.userState === 'open' && r.suggestion && r.suggestion.action !== 'skip')
      .sort((a, b) => b.suggestion!.relevance - a.suggestion!.relevance);
    const relationCounts = countRelations(open, relations);
    const visible = filterByRelation(open, relations, relationFilter).filter((r) => showBelow || r.suggestion!.relevance >= minRelevance);
    const byAction = (rs: PostRecord[]) => (actionFilter === 'all' ? rs : rs.filter((r) => r.suggestion!.action === actionFilter));
    const actionCounts: Record<ActionFilter, number> = { all: visible.length, comment: 0, repost: 0, react: 0 };
    for (const r of visible) actionCounts[r.suggestion!.action as Exclude<ActionFilter, 'all'>]++;
    return {
      relationCounts,
      actionCounts,
      proposals: byAction(visible),
      hidden: byAction(open).length - byAction(visible).length,
      collected: records.filter((r) => r.state === 'collected' && r.userState === 'open'),
      history: historyFilter === 'all' ? records : records.filter((r) => r.state === historyFilter),
    };
  }, [records, minRelevance, showBelow, historyFilter, relations, relationFilter, actionFilter]);

  if (!settings || !profiles || !status || !secrets) return null;
  // Vista iniziale: ciò che aspetta l'utente (raccolti o proposte), altrimenti il suo profilo.
  const activeView: Tab = view ?? (lists.collected.length && settings.analysisMode !== 'auto' ? 'collected' : lists.actionCounts.all ? 'proposals' : 'me');

  const provider = settings.activeProvider;
  const providerReady =
    provider === 'claudeCode' ? true : provider === 'custom' ? !!settings.providers.custom?.model : !!secrets[provider];
  const profileReady = !!profile && (!!profile.about.trim() || profile.topics.length > 0);
  const showSetup = !providerReady || !profileReady || (records.length === 0 && !tab.onFeed);
  const proposals = lists.actionCounts.all;
  const autoscrollOn = autoscrollState === 'running';

  const pipeline: PipelineState = !providerReady || (status.lastError && status.queued > 0 && !status.analyzing)
    ? 'paused'
    : status.analyzing > 0
      ? 'analyzing'
      : tab.onFeed
        ? 'listening'
        : 'idle';

  const changeModel = async (id: ProviderId, model: string) => {
    if (id === 'claudeCode' && id !== provider && !(await ensureNativeMessaging())) return;
    await setSettings({
      ...settings,
      activeProvider: id,
      providers: { ...settings.providers, [id]: { ...settings.providers[id], model: model || settings.providers[id]?.model || '' } },
    });
  };

  const toggleAutoscroll = async (on: boolean) => {
    if (!on) {
      await sendToTab(tab.id, { type: 'autoscroll:stop' });
      return;
    }
    if (!readAck()) {
      setConfirmRisk(true);
      return;
    }
    await sendToTab(tab.id, { type: 'autoscroll:start', limits: settings.autoscroll });
  };

  const toggleAutoAnalysis = async (on: boolean) => {
    await setSettings({ ...settings, analysisMode: on ? 'auto' : 'manual' });
  };

  const currentList = lists.proposals;
  const emptyKind = status.analyzing || status.queued ? 'analyzing' : records.some((r) => r.suggestion && r.userState !== 'open') ? 'done' : tab.onFeed ? 'waiting' : 'offFeed';

  return (
    <RelationsContext.Provider value={relations}>
    <div className="flex h-screen flex-col bg-neutral-50 text-sm text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="flex flex-col gap-2.5 border-b border-neutral-200 bg-white px-3 pt-2.5 pb-3 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <img src={logoUrl} alt="" className="h-5 w-5 rounded-[5px]" />
            <span className="text-[14px] font-semibold tracking-tight">Tandem</span>
          </div>
          <div className="flex items-center">
            <button
              className={cx(btnGhost, !tab.onFeed && 'opacity-40')}
              aria-label={t('panel.header.recalibrate')}
              title={tab.onFeed ? t('panel.header.recalibrate') : t('panel.header.recalibrateOffFeed')}
              onClick={() => void sendToTab(tab.id, { type: 'picker:start' })}
              disabled={!tab.onFeed}
            >
              <Crosshair size={16} />
            </button>
            <button className={btnGhost} aria-label={t('panel.header.settings')} title={t('panel.header.settings')} onClick={() => openOptions()}>
              <Settings size={16} />
            </button>
          </div>
        </div>
        <ContextBar
          settings={settings}
          profiles={profiles}
          onProfile={(id) => void setSettings({ ...settings, activeProfileId: id })}
          onModelChoice={(id, model) => void changeModel(id, model)}
        />
        {providerReady && (
          <StatusStrip
            status={status}
            state={pipeline}
            proposals={proposals}
            collected={lists.collected.length}
            autoAnalysis={settings.analysisMode === 'auto'}
            onAutoAnalysis={(on) => void toggleAutoAnalysis(on)}
            autoscroll={autoscrollOn}
            autoscrollDisabled={!tab.onFeed}
            onAutoscroll={(on) => void toggleAutoscroll(on)}
          />
        )}
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="flex flex-col gap-2.5 p-3 empty:hidden">
          {confirmRisk && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
              <p className="font-medium">{t('panel.risk.title')}</p>
              <p className="mt-1">{t('panel.risk.body', { posts: settings.autoscroll.maxPosts, minutes: settings.autoscroll.maxMinutes })}</p>
              <div className="mt-2 flex gap-2">
                <button
                  className={btn}
                  onClick={() => {
                    try {
                      localStorage.setItem(RISK_ACK_KEY, '1');
                    } catch {
                      /* ignora */
                    }
                    setConfirmRisk(false);
                    void toggleAutoscroll(true);
                  }}
                >
                  {t('panel.risk.confirm')}
                </button>
                <button className={btn} onClick={() => setConfirmRisk(false)}>
                  {t('panel.risk.cancel')}
                </button>
              </div>
            </div>
          )}

          {health?.state === 'broken' && (
            <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100">
              <Crosshair size={14} className="mt-px shrink-0" />
              <div className="flex-1">
                <p className="font-medium">{t('panel.health.title')}</p>
                <p className="mt-0.5 opacity-80">{health.candidates ? t('panel.health.candidates', { count: health.candidates }) : t('panel.health.changed')}</p>
                <button className={`${btn} mt-2`} onClick={() => void sendToTab(tab.id, { type: 'picker:start' })} disabled={!tab.onFeed}>
                  <Crosshair size={12} /> {t('panel.health.pick')}
                </button>
              </div>
            </div>
          )}

          {providerReady && status.lastError && (
            <div
              className={cx(
                'flex items-start gap-2 rounded-lg border p-3 text-xs',
                status.retrying
                  ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200',
              )}
            >
              <AlertTriangle size={14} className="mt-px shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{status.retrying ? t('panel.error.pausedTitle') : t('panel.error.stoppedTitle')}</p>
                <p className="mt-0.5 break-words opacity-90">{status.lastError}</p>
                <div className="mt-2 flex gap-2">
                  <button className={btn} onClick={() => void sendToBackground({ type: 'queue:unblock' })}>
                    {t('panel.error.retry')}
                  </button>
                  <button className={btn} onClick={() => openOptions('providers')}>
                    {t('panel.error.providerSettings', { provider: PROVIDER_LABELS[provider] })}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showSetup && <Setup settings={settings} providerReady={providerReady} profileReady={profileReady} onFeed={tab.onFeed} />}
        </div>

        {(!showSetup || records.length > 0) && (<>
        <nav className="sticky top-0 z-10 grid grid-cols-5 border-y border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900" role="tablist">
          {TABS.map(({ id, icon: Icon }) => {
            const count = id === 'collected' ? lists.collected.length : id === 'proposals' ? proposals : id === 'me' ? pastNew : 0;
            const active = activeView === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => setView(id)}
                className={cx(
                  'relative flex flex-col items-center gap-0.5 py-2 text-[11px] transition-colors',
                  active ? 'font-medium text-sky-700 dark:text-sky-400' : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100',
                )}
              >
                <span className="relative">
                  <Icon size={16} />
                  {count > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-sky-600 px-1 text-[10px] leading-4 font-semibold text-white">
                      {count}
                    </span>
                  )}
                </span>
                {t(`panel.tabs.${id}`)}
                {active && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-sky-600" />}
              </button>
            );
          })}
        </nav>

        <main className="flex flex-col gap-2.5 p-3">
          {activeView === 'collected' ? (
            lists.collected.length ? (
              <CollectedList records={lists.collected} batchSize={settings.batchSize} />
            ) : (
              <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
                <Inbox size={20} className="text-neutral-400" />
                <p className="mt-1 text-[13px] font-medium">{t('panel.collectedEmpty.title')}</p>
                <p className="text-xs text-neutral-500">{settings.analysisMode === 'auto' ? t('panel.collectedEmpty.auto') : t('panel.collectedEmpty.manual')}</p>
              </div>
            )
          ) : activeView === 'me' ? (
            profile ? (
              <>
                <PastComments />
                <PostIdeas />
                <ProfileView profileId={profile.id} autoSynthesis={!!settings.memory?.autoSynthesis} onTrain={() => setView('train')} />
              </>
            ) : null
          ) : activeView === 'train' ? (
            profile ? <Trainer records={records} profileId={profile.id} /> : null
          ) : activeView === 'history' ? (
            <>
              {profile && <OutcomeCard profileId={profile.id} />}
              <div className="flex flex-wrap gap-1">
                {HISTORY_FILTERS.map((f) => (
                  <button
                    key={f}
                    onClick={() => setHistoryFilter(f)}
                    className={cx(
                      'rounded-full border px-2.5 py-0.5 text-[11px]',
                      historyFilter === f
                        ? 'border-green-600 bg-green-600 text-white'
                        : 'border-neutral-200 text-neutral-600 hover:border-neutral-300 dark:border-neutral-800 dark:text-neutral-400',
                    )}
                  >
                    {t(`panel.historyFilters.${f}`)}
                  </button>
                ))}
              </div>
              {lists.history.length ? (
                <div className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white px-2.5 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
                  {lists.history.map((r) => (
                    <HistoryRow key={r.urn} rec={r} />
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-neutral-500">{t('panel.history.none')}</p>
              )}
            </>
          ) : (
            <>
              {lists.actionCounts.all > 0 && (
                <div className="flex rounded-full bg-white p-0.5 shadow-[0_0_0_1px_rgba(140,140,140,.25)] dark:bg-neutral-900 dark:shadow-[0_0_0_1px_var(--color-neutral-800)]" role="tablist" aria-label={t('panel.actionFilters.groupLabel')}>
                  {ACTION_FILTERS.map((f) => {
                    const n = lists.actionCounts[f.id];
                    const active = actionFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        role="tab"
                        aria-selected={active}
                        disabled={!n && !active}
                        aria-label={t('panel.actionFilters.aria', { label: t(`panel.actionFilters.${f.id}`), count: n })}
                        title={t(`panel.actionFilters.${f.id}`)}
                        onClick={() => setActionFilter(f.id)}
                        className={cx(
                          'flex min-w-0 flex-1 items-center justify-center gap-1 truncate rounded-full px-1.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-40',
                          active ? 'bg-green-600 text-white' : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800',
                        )}
                      >
                        {f.icon ? <f.icon size={13} aria-hidden /> : <span className="truncate">{t(`panel.actionFilters.${f.id}`)}</span>}
                        <span className={cx('tabular-nums', active ? 'opacity-90' : 'opacity-60')}>{n}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <RelationFilterBar value={relationFilter} onChange={setRelationFilter} counts={lists.relationCounts} />
              {(currentList.length > 0 || lists.hidden > 0) && (
                <div className="flex items-center justify-between text-[11px] text-neutral-500">
                  <span>
                    {showBelow ? t('panel.proposals.sorted') : t('panel.proposals.sortedThreshold', { threshold: minRelevance })}
                  </span>
                  {(lists.hidden > 0 || showBelow) && (
                    <button className="text-sky-700 hover:underline dark:text-sky-400" onClick={() => setShowBelow(!showBelow)}>
                      {showBelow ? t('panel.proposals.hideBelow') : t('panel.proposals.showBelow', { count: lists.hidden })}
                    </button>
                  )}
                </div>
              )}
              {currentList.length ? (
                currentList.map((r) =>
                  r.suggestion!.action === 'react' ? <ReactionRow key={r.urn} rec={r} /> : <SuggestionCard key={`${r.urn}-${r.analyzedAt}`} rec={r} />,
                )
              ) : emptyKind === 'analyzing' && providerReady ? (
                <>
                  <SkeletonCard />
                  <SkeletonCard />
                </>
              ) : (
                <Empty kind={emptyKind} hidden={lists.hidden} onShowHidden={() => setShowBelow(true)} />
              )}
            </>
          )}
        </main>
        </>)}
      </div>

      <footer className="relative flex items-center justify-between gap-2 border-t border-neutral-200 bg-white px-3 py-1.5 text-[11px] text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
        <span className="truncate">
          {overrides ? t('panel.footer.noteCustom') : t('panel.footer.note')}
        </span>
        <button className={cx(btnGhost, 'gap-1 text-[11px]')} onClick={() => setExportOpen(!exportOpen)} disabled={!records.length}>
          <Download size={12} /> {t('panel.footer.export')}
        </button>
        {exportOpen && (
          <div
            className="absolute right-2 bottom-full mb-1 w-32 overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-xs shadow-lg dark:border-neutral-800 dark:bg-neutral-900"
            onMouseLeave={() => setExportOpen(false)}
          >
            {(['csv', 'json'] as const).map((f) => (
              <button
                key={f}
                className="block w-full px-3 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-800"
                onClick={() => {
                  exportRecords(records, f);
                  setExportOpen(false);
                }}
              >
                {f.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </footer>
    </div>
    </RelationsContext.Provider>
  );
}
