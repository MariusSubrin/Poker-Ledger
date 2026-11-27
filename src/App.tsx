import { useState, useMemo, useEffect, useCallback } from 'react';
import { Header } from './components/layout/Header';
import { BottomNav } from './components/layout/BottomNav';
import { Card } from './components/common/Card';
import { Button } from './components/common/Button';
import { AuthModal } from './components/auth/AuthModal';
import { JoinOrCreateGroupModal } from './components/groups/JoinOrCreateGroupModal';
import { InviteModal } from './components/groups/InviteModal';
import { MemberList } from './components/groups/MemberList';
import { ChipEntryForm } from './components/results/ChipEntryForm';
import { PokerTrendChart } from './components/charts/PokerTrendChart';
import { PokerHandsGuide } from './components/poker/PokerHandsGuide';
import { UserProfileModal } from './components/profile/UserProfileModal';
import { useAuth } from './context/AuthContext';
import { getGroupMembers } from './services/groups';
import { getGroupResults } from './services/results';
import { NavigationTab, GroupMember, DailyResult } from './types';
import { formatChips, formatVariation } from './utils/chipCalculations';
import { formatDateFr } from './utils/date';
import {
  calculatePlayerStats,
  calculateLeaderboard
} from './utils/statistics';
import {
  TrendingUp,
  TrendingDown,
  Award,
  Calendar,
  AlertCircle,
  Plus,
  ArrowRight,
  UserPlus,
  LogIn,
  KeyRound,
  Users
} from 'lucide-react';

export function App() {
  const {
    user,
    profile,
    groups,
    currentGroup,
    membership,
    isLoading,
    refreshSession,
    selectGroup,
    signOut
  } = useAuth();

  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');

  // Modales
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [groupModalTab, setGroupModalTab] = useState<'join' | 'create'>('create');
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [editDateForCount, setEditDateForCount] = useState<string | undefined>(undefined);

  // Données réelles du groupe actif
  const [members, setMembers] = useState<(GroupMember & { chips?: number })[]>([]);
  const [allResults, setAllResults] = useState<DailyResult[]>([]);
  const [isLoadingGroupData, setIsLoadingGroupData] = useState(false);

  const loadGroupData = useCallback(async () => {
    if (!user || !currentGroup?.id) {
      setMembers([]);
      setAllResults([]);
      return;
    }

    setIsLoadingGroupData(true);
    try {
      const [fetchedMembers, fetchedResults] = await Promise.all([
        getGroupMembers(currentGroup.id),
        getGroupResults(currentGroup.id)
      ]);

      const latestByUser = new Map<string, DailyResult>();
      for (const r of fetchedResults) {
        const existing = latestByUser.get(r.userId);
        if (!existing || r.resultDate > existing.resultDate) {
          latestByUser.set(r.userId, r);
        }
      }

      const enrichedMembers = fetchedMembers.map((m) => ({
        ...m,
        chips: latestByUser.get(m.userId)?.total
      }));

      setMembers(enrichedMembers);
      setAllResults(fetchedResults);
    } finally {
      setIsLoadingGroupData(false);
    }
  }, [user, currentGroup?.id]);

  useEffect(() => {
    loadGroupData();
  }, [loadGroupData]);

  const effectiveUserId = user?.id || '';
  const effectiveGroupId = currentGroup?.id || '';
  const isOwner = membership?.role === 'owner';
  const userDisplayName =
    membership?.nickname || profile?.displayName || user?.email?.split('@')[0] || 'Invité';
  const groupDisplayName =
    currentGroup?.name || (user ? 'Aucune table active' : 'Poker Ledger');

  const openGroupModal = (tab: 'join' | 'create') => {
    setGroupModalTab(tab);
    setIsGroupModalOpen(true);
  };

  // Calcul dynamique des statistiques pour l'utilisateur actif
  const userResults = useMemo(
    () => (effectiveUserId ? allResults.filter((r) => r.userId === effectiveUserId) : []),
    [allResults, effectiveUserId]
  );

  const userStats = useMemo(
    () => calculatePlayerStats(userResults),
    [userResults]
  );

  // Calcul dynamique du classement de la table
  const leaderboard = useMemo(
    () => calculateLeaderboard(members, allResults),
    [members, allResults]
  );

  const handleResultSaved = (savedResult: DailyResult) => {
    setAllResults((prev) => {
      const idx = prev.findIndex(
        (r) =>
          r.groupId === savedResult.groupId &&
          r.userId === savedResult.userId &&
          r.resultDate === savedResult.resultDate
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = savedResult;
        return updated;
      }
      return [...prev, savedResult];
    });
    loadGroupData();
  };

  const renderAuthPrompt = () => (
    <Card variant="brass" className="p-6 text-center space-y-4">
      <div className="w-12 h-12 rounded-full bg-[#08140e] border border-[#c5a059]/40 flex items-center justify-center mx-auto text-[#dfba73]">
        <LogIn className="w-5 h-5" />
      </div>
      <div className="space-y-1.5 max-w-md mx-auto">
        <h2 className="font-serif font-black text-lg text-[#f5ebd7] uppercase tracking-wider">
          Bienvenue sur Poker Ledger
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          Connectez-vous avec votre e-mail pour créer votre table, inviter vos collègues et suivre vos jetons session après session.
        </p>
      </div>
      <Button variant="primary" size="md" onClick={() => setIsAuthModalOpen(true)}>
        <LogIn className="w-4 h-4 mr-1.5" />
        Se connecter / Créer un compte
      </Button>
    </Card>
  );

  const renderNoGroupPrompt = () => (
    <Card variant="brass" className="p-6 text-center space-y-4">
      <div className="w-12 h-12 rounded-full bg-[#08140e] border border-[#c5a059]/40 flex items-center justify-center mx-auto text-[#dfba73]">
        <Users className="w-5 h-5" />
      </div>
      <div className="space-y-1.5 max-w-md mx-auto">
        <h2 className="font-serif font-black text-lg text-[#f5ebd7] uppercase tracking-wider">
          Aucune table active
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          Créez une nouvelle table de poker pour vos collègues ou saisissez un code d’invitation pour rejoindre une table existante.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
        <Button variant="primary" size="md" onClick={() => openGroupModal('create')}>
          <Plus className="w-4 h-4 mr-1.5" />
          Créer une table
        </Button>
        <Button variant="outline" size="md" onClick={() => openGroupModal('join')}>
          <KeyRound className="w-4 h-4 mr-1.5" />
          Rejoindre avec un code
        </Button>
      </div>
    </Card>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#08140e] text-[#ecefed] pb-safe font-sans selection:bg-[#c5a059] selection:text-[#08140e]">
      {/* En-tête de table */}
      <Header
        groupName={groupDisplayName}
        userNickname={userDisplayName}
        isAuthenticated={Boolean(user)}
        isOwner={isOwner && Boolean(currentGroup)}
        onProfileClick={() => setIsProfileModalOpen(true)}
        onLoginClick={() => setIsAuthModalOpen(true)}
        onLogoutClick={signOut}
        onInviteClick={() => setIsInviteModalOpen(true)}
      />

      {/* Corps principal */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* =========================================================================
            ONGLET 1 : TABLEAU DE BORD
           ========================================================================= */}
        {activeTab === 'dashboard' && (
          <section className="space-y-6" aria-labelledby="dashboard-heading">
            <div className="flex items-baseline justify-between border-b border-[#1c3527] pb-3">
              <div>
                <h1 id="dashboard-heading" className="font-serif font-black text-xl sm:text-2xl text-[#f5ebd7] tracking-wider uppercase">
                  État de la Table
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  {currentGroup
                    ? `${currentGroup.name} • ${members.filter((m) => m.status === 'active').length} joueur(s) actif(s)`
                    : 'Tableau de bord'}
                </p>
              </div>
              {userStats.lastRecordDate && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-medium text-[#dfba73] bg-[#0e2219] px-2.5 py-1 rounded border border-[#c5a059]/30">
                    {formatDateFr(userStats.lastRecordDate)}
                  </span>
                </div>
              )}
            </div>

            {isLoading ? (
              <Card className="p-6 text-center text-xs text-slate-400">
                Chargement de votre session...
              </Card>
            ) : !user ? (
              renderAuthPrompt()
            ) : !currentGroup ? (
              renderNoGroupPrompt()
            ) : (
              <>
                {isOwner && !isLoadingGroupData && members.length <= 1 && (
                  <Card className="bg-[#0e2219] border-[#c5a059]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#f5ebd7]">
                        Table « {currentGroup.name} » prête !
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Générez un code d’invitation pour ajouter vos collègues à la table.
                      </p>
                    </div>
                    <Button variant="primary" size="sm" onClick={() => setIsInviteModalOpen(true)}>
                      <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                      Inviter des joueurs
                    </Button>
                  </Card>
                )}

                {/* Bilan personnel - Données réelles */}
                <Card variant="brass" className="relative overflow-hidden">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div>
                      <span className="text-[11px] font-bold font-serif uppercase tracking-widest text-[#dfba73]">
                        Mon Tapis Actuel
                      </span>
                      <div className="flex items-baseline gap-2.5 mt-1.5">
                        <span className="font-serif text-4xl sm:text-5xl font-black text-[#ffffff] tracking-tight">
                          {formatChips(userStats.currentTotal)}
                        </span>
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest">jetons</span>
                      </div>

                      <div className="flex items-center gap-3 mt-3">
                        <span
                          className={`inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg border ${
                            (userStats.variation ?? 0) > 0
                              ? 'text-emerald-400 bg-emerald-950/70 border-emerald-800/60'
                              : (userStats.variation ?? 0) < 0
                              ? 'text-red-400 bg-red-950/70 border-red-800/60'
                              : 'text-slate-300 bg-slate-900 border-slate-700'
                          }`}
                        >
                          {(userStats.variation ?? 0) >= 0 ? (
                            <TrendingUp className="w-3.5 h-3.5 mr-1" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5 mr-1" />
                          )}
                          {formatVariation(userStats.variation)} vs session précédente
                        </span>

                        {userStats.lastRecordDate && (
                          <span className="text-xs text-slate-400 flex items-center gap-1 font-mono">
                            <Calendar className="w-3 h-3 text-slate-500" />
                            {formatDateFr(userStats.lastRecordDate)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => setActiveTab('count')}
                        className="shadow-lg shadow-black/50"
                      >
                        <Plus className="w-4 h-4 mr-1.5" />
                        Enregistrer mon stock
                      </Button>
                    </div>
                  </div>
                </Card>

                {/* Statistiques dérivées calculées à la volée */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Card padding="sm" className="bg-[#0b1a13] border-[#183525]">
                    <span className="text-[11px] font-medium text-slate-400">Record personnel</span>
                    <p className="font-serif text-xl font-bold text-[#f5ebd7] mt-1">
                      {userStats.personalBest ? formatChips(userStats.personalBest.total) : '—'}
                    </p>
                    <span className="text-[10px] text-[#dfba73] flex items-center gap-1 mt-1 font-mono">
                      <Award className="w-3 h-3" />
                      {userStats.personalBest ? formatDateFr(userStats.personalBest.date) : 'Aucun'}
                    </span>
                  </Card>

                  <Card padding="sm" className="bg-[#0b1a13] border-[#183525]">
                    <span className="text-[11px] font-medium text-slate-400">Plus forte hausse</span>
                    <p className="font-serif text-xl font-bold text-emerald-400 mt-1">
                      {userStats.bestPositiveDiff ? `+${userStats.bestPositiveDiff.amount}` : '—'}
                    </p>
                    <span className="text-[10px] text-slate-400 mt-1 block font-mono">
                      {userStats.bestPositiveDiff ? formatDateFr(userStats.bestPositiveDiff.date) : 'Une session'}
                    </span>
                  </Card>

                  <Card padding="sm" className="bg-[#0b1a13] border-[#183525]">
                    <span className="text-[11px] font-medium text-slate-400">Plus forte baisse</span>
                    <p className="font-serif text-xl font-bold text-red-400 mt-1">
                      {userStats.worstNegativeDiff ? userStats.worstNegativeDiff.amount : '—'}
                    </p>
                    <span className="text-[10px] text-slate-400 mt-1 block font-mono">
                      {userStats.worstNegativeDiff ? formatDateFr(userStats.worstNegativeDiff.date) : 'Une session'}
                    </span>
                  </Card>

                  <Card padding="sm" className="bg-[#0b1a13] border-[#183525]">
                    <span className="text-[11px] font-medium text-slate-400">Relevés validés</span>
                    <p className="font-serif text-xl font-bold text-slate-200 mt-1">
                      {userStats.totalEntries}
                    </p>
                    <span className="text-[10px] text-slate-400 mt-1 block">Sessions suivies</span>
                  </Card>
                </div>

                {/* Courbe collective Recharts (Données réelles sans interpolation fictive) */}
                {allResults.length > 0 ? (
                  <PokerTrendChart
                    members={members}
                    results={allResults}
                    currentUserId={effectiveUserId}
                  />
                ) : (
                  <Card className="bg-[#0b1a13] border-[#183525] p-5 text-center text-xs text-slate-400">
                    Aucun relevé enregistré sur cette table pour le moment. Cliquez sur « Enregistrer mon stock » pour démarrer le graphique.
                  </Card>
                )}

                {/* Classement de la table avec synchronisation apparente */}
                <Card className="bg-[#0b1a13] border-[#183525]">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#183525]">
                    <div className="flex items-center gap-2">
                      <span className="font-serif font-bold text-sm text-[#f5ebd7] tracking-wider uppercase">
                        Classement de la table
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 bg-[#0e2219] px-2 py-0.5 rounded border border-[#1b3d2c]">
                        {leaderboard.length} joueur(s)
                      </span>
                    </div>
                    <button
                      onClick={() => setActiveTab('players')}
                      className="text-xs text-[#dfba73] hover:text-[#f5ebd7] font-semibold flex items-center gap-1 transition-colors"
                    >
                      Tous les membres <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  {leaderboard.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">
                      Aucun classement disponible pour le moment.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {leaderboard.map((player) => {
                        const isMe = player.userId === effectiveUserId;

                        return (
                          <div
                            key={player.userId}
                            className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                              isMe
                                ? 'bg-[#12281d] border-[#c5a059]/40'
                                : 'bg-[#08140e] border-[#183525] hover:border-[#224734]'
                            } ${player.status === 'archived' ? 'opacity-60' : ''}`}
                          >
                            <div className="flex items-center gap-3">
                              <span className={`w-6 text-center font-serif font-black text-xs ${
                                player.rank === 1 ? 'text-[#dfba73]' : 'text-slate-400'
                              }`}>
                                #{player.rank}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-bold text-slate-100">{player.nickname}</p>
                                  {isMe && (
                                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#dfba73] bg-[#c5a059]/15 px-1.5 py-0.2 rounded border border-[#c5a059]/30">
                                      Moi
                                    </span>
                                  )}
                                  {player.status === 'archived' && (
                                    <span className="text-[9px] font-bold text-slate-400 bg-slate-800/80 px-1.5 py-0.2 rounded border border-slate-700">
                                      Archivé
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-[11px] text-slate-400 font-mono">
                                    {player.lastRecordDate ? formatDateFr(player.lastRecordDate) : 'Aucun relevé'}
                                  </span>

                                  {/* Signal explicite si les dates des derniers relevés diffèrent entre joueurs */}
                                  {!player.isSynchronizedWithLatest && player.lastRecordDate && (
                                    <span className="text-amber-400 text-[10px] flex items-center gap-0.5">
                                      • <AlertCircle className="w-3 h-3" /> Relevé antérieur
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="text-right">
                              <p className="font-serif font-black text-base text-[#ffffff]">
                                {formatChips(player.total)}
                              </p>
                              <span
                                className={`text-[11px] font-bold font-mono ${
                                  (player.variation ?? 0) > 0
                                    ? 'text-emerald-400'
                                    : (player.variation ?? 0) < 0
                                    ? 'text-red-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {formatVariation(player.variation)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </>
            )}
          </section>
        )}

        {/* =========================================================================
            ONGLET 2 : COMPTER (SAISIE DÉDIÉE DES JETONS)
           ========================================================================= */}
        {activeTab === 'count' && (
          <section className="space-y-6" aria-labelledby="count-heading">
            {!user ? (
              renderAuthPrompt()
            ) : !currentGroup ? (
              renderNoGroupPrompt()
            ) : (
              <ChipEntryForm
                groupId={effectiveGroupId}
                userId={effectiveUserId}
                timezone={currentGroup.timezone || 'Europe/Paris'}
                initialDate={editDateForCount}
                onSaved={handleResultSaved}
              />
            )}
          </section>
        )}

        {/* =========================================================================
            ONGLET 3 : JOUEURS (MEMBRES ET GESTION)
           ========================================================================= */}
        {activeTab === 'players' && (
          <section className="space-y-6" aria-labelledby="players-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#1c3527] pb-3">
              <div>
                <h1 id="players-heading" className="font-serif font-black text-xl sm:text-2xl text-[#f5ebd7] tracking-wider uppercase">
                  Membres de la Table
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Gestion des tables, profils et invitations
                </p>
              </div>

              {user && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openGroupModal('create')}
                  >
                    <UserPlus className="w-3.5 h-3.5 mr-1" />
                    Changer / Créer Table
                  </Button>
                </div>
              )}
            </div>

            {!user ? (
              renderAuthPrompt()
            ) : !currentGroup ? (
              renderNoGroupPrompt()
            ) : (
              <>
                {groups.length > 1 && (
                  <Card padding="sm" className="bg-[#0b1a13] border-[#183525]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400 mr-1">
                        Vos tables :
                      </span>
                      {groups.map((item) => {
                        const isSelected = item.group.id === currentGroup.id;
                        return (
                          <button
                            key={item.group.id}
                            type="button"
                            onClick={() => selectGroup(item.group.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                              isSelected
                                ? 'bg-[#1b3d2c] text-[#dfba73] border-[#c5a059]/50'
                                : 'bg-[#08140e] text-slate-300 border-[#183525] hover:border-[#224734]'
                            }`}
                          >
                            {item.group.name}
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                )}

                <MemberList
                  members={members}
                  currentUserId={effectiveUserId}
                  isOwner={isOwner}
                  groupId={effectiveGroupId}
                  onInviteClick={() => setIsInviteModalOpen(true)}
                  onMemberArchived={loadGroupData}
                />
              </>
            )}
          </section>
        )}

        {/* =========================================================================
            ONGLET 4 : MAINS (COMBINAISONS DE POKER)
           ========================================================================= */}
        {activeTab === 'hands' && (
          <section className="space-y-6" aria-labelledby="hands-heading">
            <PokerHandsGuide />
          </section>
        )}
      </main>

      {/* Barre de navigation basse */}
      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Modales d'authentification et gestion */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <JoinOrCreateGroupModal
        isOpen={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        initialTab={groupModalTab}
        onRequireAuth={() => setIsAuthModalOpen(true)}
      />
      <InviteModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        groupId={effectiveGroupId}
        userId={effectiveUserId}
      />
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        profile={profile}
        group={currentGroup}
        membership={membership}
        userId={effectiveUserId}
        onProfileUpdated={() => {
          refreshSession(currentGroup?.id);
          loadGroupData();
        }}
        onNavigateToCount={(date) => {
          setEditDateForCount(date);
          setActiveTab('count');
        }}
      />
    </div>
  );
}
