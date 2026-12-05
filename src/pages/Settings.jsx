import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Brush, Calculator, CircleDollarSign, Download, Upload, Fingerprint, Globe, LogOut, Palette, ShieldCheck, Trash2, User, Landmark, ChevronRight, Repeat, Target } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Switch } from '@/components/ui/switch';
import useBalancePrivacy from '@/hooks/useBalancePrivacy';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { getUserSettings, saveUserSettings, exportFinancialReport, exportCeroBackup, restoreCeroBackup, validateCeroBackup, resetUserData, listRows } from '@/lib/budgetData';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/AuthContext';
import PageHeader from '@/components/layout/PageHeader';
import { useTheme } from '@/components/theme-provider';
import { currencies } from '@/lib/currencies';
import { usePageEntrance } from '@/hooks/usePageTransition';
import { cn } from '@/lib/utils';
import { themeOptions, themeStyleOptions, SarIcon } from '@/components/settings/settingsAppearance.jsx';
import { getSavedTwentyFifthRule, getSavedAutoSweepSurplus } from '@/components/settings/settingsPreferences';
import { IconTile, SettingsSection, SettingRow, SegmentedOption, ThemeStyleSwatch } from '@/components/settings/SettingsPrimitives';

export default function Settings() {
  const scope = usePageEntrance();
  const [hideBalances, setHideBalances] = useBalancePrivacy();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { user, isAuthenticated, signOut } = useAuth();
  const {
    theme,
    setTheme,
    themeStyle,
    setThemeStyle,
    resolvedTheme,
    showDecimals,
    setShowDecimals,
    hapticsEnabled,
    setHapticsEnabled,
  } = useTheme();

  const [settings, setSettings] = useState({
    theme: 'system',
    currency: 'SAR',
    onboarding_complete: true,
    budgetLogic: {
      twentyFifthRule: false,
      autoSweepSurplus: false,
      autoSweepSourceAccountId: '',
      autoSweepDestinationAccountId: '',
      autoSweepExecutionMode: 'ask',
      autoSweepAmountMode: 'surplus',
      autoSweepValue: 0,
      autoSweepMinimumBalance: 0,
    },
  });

  const [accounts, setAccounts] = useState([]);
  const [showAutoSweepDialog, setShowAutoSweepDialog] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreError, setRestoreError] = useState('');
  const [showRestoreDialog, setShowRestoreDialog] = useState(false);
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [exporting, setExporting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const requireOnline = () => {
    if (online) return true;
    window.dispatchEvent(new CustomEvent('cero:offline-write-blocked'));
    return false;
  };

  const selectedCurrency = useMemo(
    () => currencies.find((item) => item.code === settings.currency) || currencies[0],
    [settings.currency]
  );

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const [saved, accountRows] = await Promise.all([
          getUserSettings(),
          listRows('accounts', { orderBy: 'name', ascending: true }),
        ]);
        setAccounts((accountRows || []).filter((account) => !account.is_archived));

        if (saved) {
          const loadedTheme = saved?.theme || theme || 'system';
          setTheme(loadedTheme);

          setSettings((prev) => ({
            ...prev,
            theme: loadedTheme,
            currency: saved.currency || 'SAR',
            onboarding_complete: saved.onboarding_complete ?? true,
            budgetLogic: {
              ...prev.budgetLogic,
              twentyFifthRule: getSavedTwentyFifthRule(
                saved,
                prev.budgetLogic.twentyFifthRule
              ),
              autoSweepSurplus: getSavedAutoSweepSurplus(
                saved,
                prev.budgetLogic.autoSweepSurplus
              ),
              autoSweepSourceAccountId: saved.auto_sweep_source_account_id || '',
              autoSweepDestinationAccountId: saved.auto_sweep_destination_account_id || '',
              autoSweepExecutionMode: saved.auto_sweep_execution_mode || 'ask',
              autoSweepAmountMode: saved.auto_sweep_amount_mode || 'surplus',
              autoSweepValue: Number(saved.auto_sweep_value || 0),
              autoSweepMinimumBalance: Number(saved.auto_sweep_minimum_balance || 0),
            },
          }));
        }
      } catch (error) {
        console.error('Settings load failed:', error);
        toast.error('Could not load settings');
      }
    };

    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveSettings = async (newSettings) => {
    await saveUserSettings({
      onboarding_complete: newSettings.onboarding_complete ?? true,
      currency: newSettings.currency,
      currency_placement: 'before',
      theme: newSettings.theme,
      shift25th: newSettings.budgetLogic.twentyFifthRule,
      auto_sweep: newSettings.budgetLogic.autoSweepSurplus,
      auto_sweep_source_account_id: newSettings.budgetLogic.autoSweepSourceAccountId || null,
      auto_sweep_destination_account_id: newSettings.budgetLogic.autoSweepDestinationAccountId || null,
      auto_sweep_execution_mode: newSettings.budgetLogic.autoSweepExecutionMode,
      auto_sweep_amount_mode: newSettings.budgetLogic.autoSweepAmountMode,
      auto_sweep_value: Number(newSettings.budgetLogic.autoSweepValue || 0),
      auto_sweep_minimum_balance: Number(newSettings.budgetLogic.autoSweepMinimumBalance || 0),
    });

    queryClient.invalidateQueries();
  };

  const updateSetting = async (key, value) => {
    const previousSettings = settings;
    const newSettings = { ...settings, [key]: value };

    setSettings(newSettings);

    try {
      await saveSettings(newSettings);
      toast.success('Setting saved');
    } catch (error) {
      console.error('Settings save failed:', error);
      setSettings(previousSettings);
      toast.error(error.message || 'Could not save setting');
    }
  };

  const updateBudgetLogicSetting = async (key, value) => {
    const previousSettings = settings;
    const newSettings = {
      ...settings,
      budgetLogic: {
        ...settings.budgetLogic,
        [key]: value,
      },
    };

    setSettings(newSettings);

    try {
      await saveSettings(newSettings);
      toast.success('Setting saved');
    } catch (error) {
      console.error('Budget logic save failed:', error);
      setSettings(previousSettings);
      toast.error(error.message || 'Could not save budget logic setting');
    }
  };

  const handleThemeChange = (nextTheme) => {
    setTheme(nextTheme);
    setSettings((prev) => ({ ...prev, theme: nextTheme }));
    toast.success('Appearance updated');
  };

  const handleThemeStyleChange = (nextStyle) => {
    setThemeStyle(nextStyle);
    toast.success('Theme style updated');
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Sign out failed:', error);
      toast.error(error.message || 'Could not sign out');
    }
  };

  const handleExportReport = async () => {
    setExporting(true);

    try {
      const result = await exportFinancialReport();

      toast.success(`Report downloaded: ${result.filename}`);
      setShowExportDialog(false);
    } catch (error) {
      console.error('Report export failed:', error);
      toast.error(error.message || 'Could not export report');
    } finally {
      setExporting(false);
    }
  };

  const handleBackup = async () => {
    setBackingUp(true);

    try {
      const result = await exportCeroBackup();
      toast.success(`Backup downloaded: ${result.filename}`);
    } catch (error) {
      console.error('Backup export failed:', error);
      toast.error(error.message || 'Could not create backup');
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestoreFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const backup = JSON.parse(await file.text());
      validateCeroBackup(backup);
      setRestoreError('');
      setRestoreFile({ name: file.name, backup });
      setShowRestoreDialog(true);
    } catch (error) {
      console.error('Backup validation failed:', error);
      toast.error(error.message || 'Could not read Cero backup');
    }
  };

  const handleRestoreBackup = async () => {
    if (!restoreFile?.backup) return;
    setRestoreError('');
    setRestoring(true);

    try {
      await restoreCeroBackup(restoreFile.backup);
      await queryClient.cancelQueries();
      queryClient.clear();
      toast.success('Cero backup restored successfully');
      setShowRestoreDialog(false);
      setRestoreFile(null);
      window.location.reload();
    } catch (error) {
      console.error('Backup restore failed:', error);
      const details = [
        error?.message,
        error?.details,
        error?.hint,
        error?.code ? `Code: ${error.code}` : null,
      ].filter(Boolean).join(' · ');
      const message = details || 'Could not restore Cero backup';
      setRestoreError(message);
      toast.error('Restore failed. See the error in the Restore dialog.');
    } finally {
      setRestoring(false);
    }
  };

  const handleResetEverything = async () => {
    if (resetConfirmText !== 'RESET') {
      toast.error('Type RESET to confirm');
      return;
    }

    setResetting(true);

    try {
      await resetUserData();

      const resetSettings = {
        onboarding_complete: false,
        currency: 'SAR',
        currency_placement: 'before',
        theme: 'system',
        shift25th: false,
        auto_sweep: false,
      };

      await saveUserSettings(resetSettings);

      setSettings((prev) => ({
        ...prev,
        theme: resetSettings.theme,
        currency: resetSettings.currency,
        onboarding_complete: resetSettings.onboarding_complete,
        budgetLogic: {
          twentyFifthRule: resetSettings.shift25th,
          autoSweepSurplus: resetSettings.auto_sweep,
        },
      }));

      setTheme('system');
      setThemeStyle('ember-noir');
      setShowDecimals(true);
      setHapticsEnabled(false);

      await queryClient.cancelQueries();

      const userScopedKeys = [
        ['accounts', user?.id],
        ['categories', user?.id],
        ['transactions', user?.id],
        ['all-transactions', user?.id],
        ['recurring-transactions', user?.id],
        ['savings-goals', user?.id],
        ['goal-contributions', user?.id],
        ['allocations', user?.id],
        ['all-allocations', user?.id],
      ];

      userScopedKeys.forEach((queryKey) => {
        queryClient.setQueryData(queryKey, []);
      });

      queryClient.setQueryData(['user-settings', user?.id], resetSettings);
      queryClient.invalidateQueries();

      toast.success('All Cero data has been deleted. Start setup again.');
      setShowResetDialog(false);
      setResetConfirmText('');
      navigate('/onboarding', { replace: true });
    } catch (error) {
      console.error('Reset database failed:', error);
      toast.error(error.message || 'Could not reset database');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div ref={scope} className="min-h-screen bg-transparent">
      <PageHeader
        title="Settings"
        
      />

      <main className="cero-settings-page cero-page-content mx-auto w-full max-w-4xl px-4 py-2 pb-10 md:px-5 md:pb-8 lg:mx-auto lg:max-w-7xl lg:px-8 lg:py-3">
        <SettingsSection
          title="Account"
          description="Manage sign-in status and account access."
          tone="blue"
        >
          {isAuthenticated && user ? (
            <SettingRow
              icon={User}
              tone="blue"
              label={user.user_metadata?.full_name || user.email}
              description={user.email}
            >
              <Button
                variant="outline"
                size="sm"
                className="gap-2 rounded-md"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </SettingRow>
          ) : (
            <SettingRow
              icon={User}
              tone="blue"
              label="Not signed in"
              description="Sign in to sync your data."
            >
              <Button
                size="sm"
                className="rounded-md"
                onClick={() => navigate('/login', { replace: true })}
              >
                Sign in
              </Button>
            </SettingRow>
          )}
        </SettingsSection>

        <SettingsSection
          title="Preferences"
          description="Control how Cero looks and how money is displayed."
          tone="purple"
        >
          <SettingRow
            icon={Palette}
            tone="purple"
            label="Appearance"
            
            stackOnMobile
          >
            <div className="grid grid-cols-3 gap-0.5 rounded-md border border-border p-0.5">
              {themeOptions.map((option) => (
                <SegmentedOption
                  key={option.value}
                  active={theme === option.value}
                  onClick={() => handleThemeChange(option.value)}
                  icon={option.icon}
                  label={option.label}
                />
              ))}
            </div>
          </SettingRow>

          <SettingRow
            icon={Brush}
            tone="cyan"
            label="Theme style"
            
            stackOnMobile
          >
            <div className="flex flex-col items-center gap-1 lg:flex-row lg:justify-end lg:gap-3">
              <span aria-live="polite" className="order-last text-center text-xs font-medium text-muted-foreground lg:order-first lg:min-w-[90px] lg:text-right lg:text-sm">{themeStyleOptions.find(option=>option.value===themeStyle)?.label}</span>
              <div className="grid w-full grid-cols-6 justify-items-center gap-1 py-1 sm:w-[280px]">
              {themeStyleOptions.map((option) => (
                <ThemeStyleSwatch
                  key={option.value}
                  option={option}
                  active={themeStyle === option.value}
                  onSelect={handleThemeStyleChange}
                  resolvedTheme={resolvedTheme}
                />
              ))}
            </div>
            </div>
          </SettingRow>

          <SettingRow
            icon={Globe}
            tone="emerald"
            label="Currency"
            
          >
            <Select
              value={settings.currency}
              onValueChange={(value) => {
                if (!requireOnline()) return;
                updateSetting('currency', value);
              }}
            >
              <SelectTrigger disabled={!online} className="cero-currency-trigger h-9 w-auto min-w-[100px] gap-2 rounded-md px-2.5">
                <SelectValue />
              </SelectTrigger>

              <SelectContent>
                {currencies.map((item) => (
                  <SelectItem key={item.code} value={item.code}>
                    {item.code === 'SAR' ? (
                      <span className="inline-flex items-center gap-1.5">
                        <SarIcon />
                        {item.shortDisplay}
                      </span>
                    ) : (
                      item.shortDisplay
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow
            icon={CircleDollarSign}
            tone="amber"
            label="Show decimals"
            description="Display amounts without decimals when off."
          >
            <Switch checked={showDecimals} onCheckedChange={setShowDecimals} />
          </SettingRow>
        </SettingsSection>

        <SettingsSection title="Privacy">
          <SettingRow icon={ShieldCheck} label="Hide balances"
            description="Mask account balances and net worth in this browser. Transactions and spending stay visible.">
            <Switch aria-label="Hide balances" checked={hideBalances} onCheckedChange={setHideBalances} />
          </SettingRow>
        </SettingsSection>

        <SettingsSection title="Navigation" description="Customize quick access to your favorite pages.">
          <SettingRow icon={Target} label="Favorite pages" description="Choose and reorder quick navigation shortcuts" onClick={()=>window.dispatchEvent(new CustomEvent('cero:customize-nav'))}><ChevronRight size={18} className="text-muted-foreground" aria-hidden="true"/></SettingRow>
        </SettingsSection>
        <SettingsSection title="Management" description="Manage reusable account and transaction information." tone="blue">
          <SettingRow icon={User} tone="blue" label="Payees" description="Rename, merge or organize payees" onClick={()=>navigate('/settings/payees')}><ChevronRight size={18} className="text-muted-foreground" aria-hidden="true"/>
          </SettingRow>
          <SettingRow icon={Landmark} label="Institutions" description="Manage financial institutions" onClick={()=>navigate('/settings/institutions')}><ChevronRight size={18} className="text-muted-foreground" aria-hidden="true"/></SettingRow>
          <SettingRow icon={Repeat} label="Recurring rules" description="Manage recurring income, expenses and debt" onClick={()=>navigate('/settings/recurring')}><ChevronRight size={18} className="text-muted-foreground" aria-hidden="true"/></SettingRow>
          <SettingRow icon={Target} label="Savings goals" description="Manage savings goals" onClick={()=>navigate('/settings/goals')}><ChevronRight size={18} className="text-muted-foreground" aria-hidden="true"/></SettingRow>
        </SettingsSection>
        <SettingsSection
          title="Budget Behavior"
          description="Automation and rules that affect budget calculations."
          tone="amber"
        >
          <SettingRow
            icon={Calculator}
            tone="amber"
            label="Defer late-month income"
            description="Income from the 25th funds next month."
          >
            <Switch
              checked={settings.budgetLogic.twentyFifthRule}
              disabled={!online}
              onCheckedChange={(value) => {
                if (!requireOnline()) return;
                updateBudgetLogicSetting('twentyFifthRule', value);
              }}
            />
          </SettingRow>

          <SettingRow
            icon={ShieldCheck}
            tone="emerald"
            label="Auto-Sweep"
            description={settings.budgetLogic.autoSweepSurplus
              ? `${accounts.find((a) => a.id === settings.budgetLogic.autoSweepSourceAccountId)?.name || 'From'} → ${accounts.find((a) => a.id === settings.budgetLogic.autoSweepDestinationAccountId)?.name || 'To'} · ${settings.budgetLogic.autoSweepAmountMode === 'fixed' ? 'Fixed' : settings.budgetLogic.autoSweepAmountMode === 'percent' ? 'Percent' : 'Surplus'} · ${settings.budgetLogic.autoSweepExecutionMode === 'automatic' ? 'Automatic' : 'Ask first'}`
              : 'Automatically or manually transfer surplus, a fixed amount or a percentage after month-end.'}
            onClick={() => {
              if (!requireOnline()) return;
              setShowAutoSweepDialog(true);
            }}
          >
            <Switch
              checked={settings.budgetLogic.autoSweepSurplus}
              disabled={!online}
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={(value) => {
                if (!requireOnline()) return;
                if (value) {
                  setShowAutoSweepDialog(true);
                } else {
                  updateBudgetLogicSetting('autoSweepSurplus', false);
                }
              }}
            />
          </SettingRow>

        </SettingsSection>

        <SettingsSection
          title="App Experience"
          description="Device-level preferences stored safely on this browser."
          tone="cyan"
        >
          <SettingRow
            icon={Fingerprint}
            tone="purple"
            label="Haptic Feedback"
            description="Vibrate on supported devices."
          >
            <Switch checked={hapticsEnabled} onCheckedChange={setHapticsEnabled} />
          </SettingRow>
        </SettingsSection>

        <SettingsSection
          title="Data & Reports"
          description="Export your information and keep a backup outside Cero."
          tone="blue"
        >
          <SettingRow
            icon={ShieldCheck}
            tone="emerald"
            label="Cero Backup"
            description="Download your data as a backup."
          >
            <Button
              variant="outline"
              size="sm"
              className="rounded-md"
              onClick={() => {
                if (!requireOnline()) return;
                handleBackup();
              }}
              disabled={backingUp || !online}
            >
              {backingUp ? 'Backing up…' : 'Backup'}
            </Button>
          </SettingRow>

          <SettingRow
            icon={Upload}
            tone="amber"
            label="Restore Backup"
            description="Replace data from a validated backup."
          >
            <Button
              asChild
              variant="outline"
              size="sm"
              className={cn('rounded-2xl', (!online || restoring) && 'pointer-events-none opacity-50')}
            >
              <label aria-label="Restore backup from JSON file">
                {restoring ? 'Restoring…' : 'Restore'}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={handleRestoreFile}
                  disabled={restoring || !online}
                />
              </label>
            </Button>
          </SettingRow>

          <SettingRow
            icon={Download}
            tone="blue"
            label="Export Report"
            description="Download a financial report."
          >
            <Button
              variant="outline"
              size="sm"
              className="rounded-md"
              onClick={() => {
                if (!requireOnline()) return;
                setShowExportDialog(true);
              }}
              disabled={!online}
            >
              Export
            </Button>
          </SettingRow>
        </SettingsSection>

        <SettingsSection
          title="Danger Zone"
          description="Permanent actions that cannot be undone."
          tone="rose"
        >
          <SettingRow
            icon={Trash2}
            label="Reset Everything"
            description="Permanently delete all Cero data."
            danger
          >
            <Button
              variant="destructive"
              size="sm"
              className="rounded-md"
              onClick={() => {
                if (!requireOnline()) return;
                setShowResetDialog(true);
              }}
              disabled={!online}
            >
              Reset
            </Button>
          </SettingRow>
        </SettingsSection>

        <Dialog open={showAutoSweepDialog} onOpenChange={setShowAutoSweepDialog}>
          <DialogContent className="max-h-[88vh] overflow-y-auto rounded-3xl app-card-surface-strong p-5 backdrop-blur-xl sm:max-w-2xl app-desktop-wide-editor app-desktop-editor">
            <DialogHeader>
              <DialogTitle>{settings.budgetLogic.autoSweepSurplus ? 'Edit Auto-Sweep' : 'Set up Auto-Sweep'}</DialogTitle>
              <DialogDescription>
                Move money between your Cero accounts after a budget month closes. Nothing moves until the sweep is confirmed or passes your automatic rules.
              </DialogDescription>
            </DialogHeader>

            <div className="app-dialog-scroll space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">From account</label>
                  <Select value={settings.budgetLogic.autoSweepSourceAccountId || undefined} onValueChange={(value) => setSettings((prev) => ({...prev,budgetLogic:{...prev.budgetLogic,autoSweepSourceAccountId:value,autoSweepDestinationAccountId:value === prev.budgetLogic.autoSweepDestinationAccountId ? '' : prev.budgetLogic.autoSweepDestinationAccountId}}))}>
                    <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                    <SelectContent>{accounts.filter((a) => a.id !== settings.budgetLogic.autoSweepDestinationAccountId).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">To account</label>
                  <Select value={settings.budgetLogic.autoSweepDestinationAccountId || undefined} onValueChange={(value) => setSettings((prev) => ({...prev,budgetLogic:{...prev.budgetLogic,autoSweepDestinationAccountId:value,autoSweepSourceAccountId:value === prev.budgetLogic.autoSweepSourceAccountId ? '' : prev.budgetLogic.autoSweepSourceAccountId}}))}>
                    <SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger>
                    <SelectContent>{accounts.filter((a) => a.id !== settings.budgetLogic.autoSweepSourceAccountId).map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Sweep amount</label>
                <Select value={settings.budgetLogic.autoSweepAmountMode} onValueChange={(value) => setSettings((prev) => ({...prev,budgetLogic:{...prev.budgetLogic,autoSweepAmountMode:value}}))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="surplus">Surplus</SelectItem><SelectItem value="fixed">Fixed amount</SelectItem><SelectItem value="percent">Percent of surplus</SelectItem></SelectContent>
                </Select>
              </div>

              {settings.budgetLogic.autoSweepAmountMode !== 'surplus' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">{settings.budgetLogic.autoSweepAmountMode === 'percent' ? 'Percentage' : 'Fixed amount'}</label>
                  <input type="number" min="0" max={settings.budgetLogic.autoSweepAmountMode === 'percent' ? 100 : undefined} step="0.01" inputMode="decimal" value={settings.budgetLogic.autoSweepValue} onChange={(event) => setSettings((prev) => ({...prev,budgetLogic:{...prev.budgetLogic,autoSweepValue:event.target.value}}))} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Mode</label>
                <Select value={settings.budgetLogic.autoSweepExecutionMode} onValueChange={(value) => setSettings((prev) => ({...prev,budgetLogic:{...prev.budgetLogic,autoSweepExecutionMode:value}}))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="ask">Ask me first</SelectItem><SelectItem value="automatic">Run automatically</SelectItem></SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Keep in source</label>
                <input type="number" min="0" step="0.01" inputMode="decimal" value={settings.budgetLogic.autoSweepMinimumBalance} onChange={(event) => setSettings((prev) => ({...prev,budgetLogic:{...prev.budgetLogic,autoSweepMinimumBalance:event.target.value}}))} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
                <p className="text-xs text-muted-foreground">Cero will never sweep below this balance.</p>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAutoSweepDialog(false)}>Cancel</Button>
              <Button
                onClick={async () => {
                  if (!settings.budgetLogic.autoSweepSourceAccountId || !settings.budgetLogic.autoSweepDestinationAccountId) {
                    toast.error('Choose both accounts');
                    return;
                  }
                  const enabled = {...settings,budgetLogic:{...settings.budgetLogic,autoSweepSurplus:true,autoSweepValue:Number(settings.budgetLogic.autoSweepValue || 0),autoSweepMinimumBalance:Number(settings.budgetLogic.autoSweepMinimumBalance || 0)}};
                  try {
                    await saveSettings(enabled);
                    setSettings(enabled);
                    setShowAutoSweepDialog(false);
                    toast.success('Auto-Sweep saved');
                  } catch (error) {
                    console.error('Auto-Sweep save failed:', error);
                    toast.error(error.message || 'Could not save Auto-Sweep');
                  }
                }}
              >
                Save & Enable
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showRestoreDialog} onOpenChange={(open) => {
          if (!restoring) {
            setShowRestoreDialog(open);
            if (!open) setRestoreFile(null);
          }
        }}>
          <DialogContent className="overflow-hidden rounded-3xl app-card-surface-strong p-0 shadow-[0_24px_80px_rgba(15,23,42,0.22)] backdrop-blur-2xl dark:shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
            <DialogHeader className="border-b border-border/50 px-6 py-5">
              <DialogTitle className="flex items-center gap-3 text-lg font-bold">
                <IconTile icon={Upload} tone="amber" />
                Restore Cero Backup
              </DialogTitle>
              <DialogDescription className="pt-2 text-sm leading-6">
                {restoreFile?.name} passed the client format check. Restoring will replace all Cero cloud data for this account. The database restore is atomic: if any validation or insert fails, your existing data is kept.
              </DialogDescription>
            </DialogHeader>
            {restoreError && (
              <div
                role="alert"
                className="mx-6 mt-5 rounded-2xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm leading-5 text-destructive"
              >
                <div className="font-semibold">Restore failed</div>
                <div className="mt-1 break-words">{restoreError}</div>
              </div>
            )}
            <DialogFooter className="gap-2 px-6 py-5 sm:gap-2">
              <Button
                variant="outline"
                className="rounded-md"
                disabled={restoring}
                onClick={() => setShowRestoreDialog(false)}
              >
                Cancel
              </Button>
              <Button
                className="rounded-md"
                disabled={restoring}
                onClick={handleRestoreBackup}
              >
                {restoring ? 'Restoring…' : 'Restore backup'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showExportDialog} onOpenChange={setShowExportDialog}>
          <DialogContent className="overflow-hidden rounded-3xl app-card-surface-strong p-0 shadow-[0_24px_80px_rgba(15,23,42,0.22)] backdrop-blur-2xl dark:shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
            <DialogHeader className="border-b border-border/50 px-6 py-5">
              <DialogTitle className="flex items-center gap-3 text-lg font-bold">
                <IconTile icon={Download} tone="blue" />
                Export Financial Report
              </DialogTitle>
              <DialogDescription className="pt-2 text-sm leading-6">
                This downloads your current Cero data as an HTML report you can save,
                print, or share for review.
              </DialogDescription>
            </DialogHeader>

            <div className="px-6 py-5 text-sm text-muted-foreground">
              The export includes accounts, transactions, categories, budgets,
              recurring rules, goals, and a summary of your current settings.
            </div>

            <DialogFooter className="border-t border-border/50 px-6 py-4">
              <Button
                variant="outline"
                className="rounded-md"
                onClick={() => setShowExportDialog(false)}
                disabled={exporting}
              >
                Cancel
              </Button>
              <Button
                className="rounded-md"
                onClick={handleExportReport}
                disabled={exporting}
              >
                {exporting ? 'Exporting…' : 'Download Report'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
          <DialogContent className="overflow-hidden rounded-3xl border border-destructive/25 app-card-surface-strong p-0 shadow-[0_24px_80px_rgba(127,29,29,0.22)] backdrop-blur-2xl dark:shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
            <DialogHeader className="border-b border-destructive/20 px-6 py-5">
              <DialogTitle className="flex items-center gap-3 text-lg font-bold text-destructive">
                <IconTile icon={AlertTriangle} tone="rose" />
                Reset Everything
              </DialogTitle>
              <DialogDescription className="pt-2 text-sm leading-6">
                This permanently deletes all Cero data for this account. This action
                cannot be undone.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 px-6 py-5">
              <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm leading-6 text-muted-foreground">
                This deletes accounts, transactions, monthly plans, categories,
                recurring rules, savings goals, and stored settings. Export a backup before continuing if you want to keep a copy of your data.
              </div>

              <label className="block space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Type RESET to confirm
                </span>
                <input
                  value={resetConfirmText}
                  onChange={(event) => setResetConfirmText(event.target.value)}
                  className="h-11 w-full rounded-2xl border border-border app-card-surface-strong px-4 text-sm font-semibold outline-none ring-offset-background transition focus:ring-2 focus:ring-destructive/30"
                  placeholder="RESET"
                />
              </label>
            </div>

            <DialogFooter className="border-t border-border/50 px-6 py-4">
              <Button
                variant="outline"
                className="rounded-md"
                onClick={() => setShowResetDialog(false)}
                disabled={resetting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                className="rounded-md"
                onClick={handleResetEverything}
                disabled={resetting || resetConfirmText !== 'RESET'}
              >
                {resetting ? 'Resetting…' : 'Delete Everything'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
