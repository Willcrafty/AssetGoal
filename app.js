  let state = {
    isPro: false,
    soundEnabled: true,
    profile: null,
    hysaRate: 4.5,
    chartHorizonYears: 3,
    monthlyIncome: 0,
    paycheckAmount: 0,
    payPeriodsPerYear: 26,
    paycheckAmounts: ['', '', '', ''],
    transactions: [],
    monthlyBudgets: {},
    squadGoalId: null,
    expenses: [],
    variableExpenses: {
      fuel: 0,
      dining: 0,
      subscriptions: 0,
      medical: 0,
      other: 0
    },
    debt: {
      monthlyPayments: 0,
      totalBalance: 0,
      averageRate: 0
    },
    balances: {
      cashSavings: 0,
      retirementSavings: 0
    },
    get totalExpenses() {
      const recurring = this.expenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
      const variable = Object.values(this.variableExpenses).reduce((sum, amount) => sum + (Number(amount) || 0), 0);
      return recurring + variable + (Number(this.debt.monthlyPayments) || 0);
    },
    get netCashflow() {
      return this.monthlyIncome - this.totalExpenses;
    },
    get currentMonthCashflow() {
      return this.netCashflow + getCurrentMonthOneOffNet();
    },
    emergencyFund: {
      enabled: false,
      targetMonths: 3,
      customTargetMonths: 3,
      useCustomTargetMonths: false,
      allocPercent: 0
    },
    retirement: {
      currAge: 20,
      targetAge: 60,
      returnRate: 8.0,
      allocPercent: 0,
      startingBalance: 0,
      employerMatchPercent: 0
    },
    goals: []
  };

  let homeChart = null;
  let retirementChart = null;
  let selectedOneOffMonth = null;
  let selectedMonthKey = null;
  let editingTransactionId = null;
  let lastSavedAt = null;
  let developerToolsUnlocked = false;
  let deletingAllData = false;
  let nativeSaveQueue = Promise.resolve();
  const developerToolsPassword = 'code';
  const storageKey = 'assetgoal_state_v13';
  const accountSyncTable = 'assetgoal_data';
  const adoptedCloudSnapshotKey = 'assetgoal_adopted_cloud_snapshot_v1';
  const nativeOAuthRedirectUrl = 'com.assetgoal.app://auth/callback';
  let supabaseClient = null;
  let syncAccount = null;
  let accountPasswordRecovery = false;
  let accountSyncReady = false;
  let accountSyncTimer = null;
  let queuedAccountSyncData = null;
  let accountSyncQueue = Promise.resolve();
  let accountSyncBusy = false;
  let accountDataConflictResolver = null;
  let replacingDeviceDataWithCloud = false;
  let lastNativeOAuthCode = null;
  const freeExpenseLimit = 3;
  const defaultColorScheme = 'mocha';
  const legacyColorSchemes = {
    warm: 'mocha',
    ocean: 'dark-gray',
    forest: 'evergreen',
    berry: 'evergreen',
    orange: 'evergreen',
    midnight: 'black'
  };
  const colorSchemes = {
    mocha: {
      name: 'Mocha',
      colors: {
        '--theme-outer-bg': '#0F0A08',
        '--theme-app-bg': '#170F0B',
        '--theme-card-bg': '#241711',
        '--theme-border': '#3D2A20',
        '--theme-border-subtle': '#2A1C14',
        '--theme-border-strong': '#806344',
        '--theme-accent': '#E2B887',
        '--theme-accent-contrast': '#170F0B',
        '--theme-text': '#FDFBF7',
        '--theme-text-soft': '#D7C6B8',
        '--theme-muted': '#A38A7E',
        '--theme-gradient-from': '#4A3425',
        '--theme-gradient-to': '#241711'
      }
    },
    white: {
      name: 'Vanilla Cloud',
      colors: {
        '--theme-outer-bg': '#E9EAEC',
        '--theme-app-bg': '#F5F5F6',
        '--theme-card-bg': '#FFFFFF',
        '--theme-border': '#D9DADD',
        '--theme-border-subtle': '#E8E9EB',
        '--theme-border-strong': '#9A9DA3',
        '--theme-accent': '#59616B',
        '--theme-accent-contrast': '#FFFFFF',
        '--theme-text': '#2B2D31',
        '--theme-text-soft': '#4B4F56',
        '--theme-muted': '#5F646B',
        '--theme-gradient-from': '#E4E6E9',
        '--theme-gradient-to': '#FFFFFF'
      }
    },
    black: {
      name: 'Onyx',
      colors: {
        '--theme-outer-bg': '#000000',
        '--theme-app-bg': '#000000',
        '--theme-card-bg': '#0A0A0A',
        '--theme-border': '#242424',
        '--theme-border-subtle': '#181818',
        '--theme-border-strong': '#555555',
        '--theme-accent': '#F4F4F5',
        '--theme-accent-contrast': '#090909',
        '--theme-text': '#FFFFFF',
        '--theme-text-soft': '#D4D4D8',
        '--theme-muted': '#A1A1AA',
        '--theme-gradient-from': '#171717',
        '--theme-gradient-to': '#000000'
      }
    },
    'dark-gray': {
      name: 'Graphite',
      colors: {
        '--theme-outer-bg': '#141414',
        '--theme-app-bg': '#202020',
        '--theme-card-bg': '#2B2B2B',
        '--theme-border': '#414141',
        '--theme-border-subtle': '#333333',
        '--theme-border-strong': '#707070',
        '--theme-accent': '#D1D5DB',
        '--theme-accent-contrast': '#202020',
        '--theme-text': '#F5F5F5',
        '--theme-text-soft': '#D4D4D4',
        '--theme-muted': '#A3A3A3',
        '--theme-gradient-from': '#454545',
        '--theme-gradient-to': '#2B2B2B'
      }
    },
    evergreen: {
      name: 'Evergreen',
      colors: {
        '--theme-outer-bg': '#07130F',
        '--theme-app-bg': '#0C1B15',
        '--theme-card-bg': '#14271F',
        '--theme-border': '#29483A',
        '--theme-border-subtle': '#1C382D',
        '--theme-border-strong': '#4A8069',
        '--theme-accent': '#65D6A6',
        '--theme-accent-contrast': '#092016',
        '--theme-text': '#F2FFF8',
        '--theme-text-soft': '#C5DDD1',
        '--theme-muted': '#94B0A3',
        '--theme-gradient-from': '#1C4A38',
        '--theme-gradient-to': '#14271F'
      }
    }
  };
  function getProfileColorScheme() {
    const savedScheme = state.profile?.colorScheme;
    if(Object.prototype.hasOwnProperty.call(colorSchemes, savedScheme)) return savedScheme;
    return legacyColorSchemes[savedScheme] || defaultColorScheme;
  }

  const APP_VERSION = '1.1.1';
  const goalTypeSettings = {
    general: { label: 'General Asset', target: 'your asset', downPercent: 100, loanTermMonths: 0, interestRate: 0 },
    car: { label: 'Auto Purchase', target: 'your car', downPercent: 20, loanTermMonths: 60, interestRate: 6.5 },
    house: { label: 'House / Real Estate', target: 'your home', downPercent: 10, loanTermMonths: 360, interestRate: 6.5 }
  };
  const setupGuideSteps = [
    {
      id: 'income',
      tab: 'cashflow',
      title: 'Add your take-home pay',
      copy: 'Enter your take-home pay in the income fields shown. Weekly and biweekly schedules use recent paycheck amounts.',
      targetId: 'income-setup-details'
    },
    {
      id: 'frequency',
      tab: 'cashflow',
      title: 'Choose your pay schedule',
      copy: 'Select how often you’re paid. Your monthly income estimate updates automatically.',
      targetId: 'pay-frequency'
    },
    {
      id: 'bills',
      tab: 'cashflow',
      title: 'Add your monthly bills',
      copy: 'Review regular expenses or add a bill such as housing, utilities, or a subscription. This step is optional.',
      targetId: 'new-exp-name'
    },
    {
      id: 'goal-details',
      tab: 'goals',
      title: 'Name a savings goal',
      copy: 'Enter what you’re saving for and its estimated cost. Choose a goal type if it’s a car or home.',
      targetId: 'new-goal-name'
    },
    {
      id: 'goal-options',
      tab: 'goals',
      title: 'Add optional goal details',
      copy: 'You can set a target date and include extra fees. Both are optional, and you can change them later.',
      targetId: 'new-goal-date'
    },
    {
      id: 'goal-add',
      tab: 'goals',
      title: 'Add your goal to the plan',
      copy: 'When the name and cost are ready, tap “Add to my plan.” Your savings plan will appear below.',
      targetId: 'add-goal-btn'
    }
  ];

  function getGoalDownPercent(goal) {
    return goal.type === 'general' ? 100 : Math.min(100, Math.max(0, Number(goal.downPercent) || 0));
  }

  function getGoalSavingsTarget(goal) {
    return Math.max(0, (Number(goal.totalCost) || 0) * getGoalDownPercent(goal) / 100 + (Number(goal.extraCost) || 0));
  }

  function getSharedSavingsDistribution() {
    const accountBalance = Math.max(0, Number(state.balances.cashSavings) || 0);
    const emergencyTarget = getEmergencyFundTarget();
    const emergencyFund = state.emergencyFund.enabled && emergencyTarget > 0
      ? Math.min(accountBalance, emergencyTarget)
      : 0;
    const goalBalances = new Map(state.goals.map(goal => [goal.id, 0]));
    let remaining = accountBalance - emergencyFund;
    let activeGoals = state.goals.filter(goal => getGoalSavingsTarget(goal) > 0);

    while(remaining > 0 && activeGoals.length > 0) {
      const totalAllocationPercent = activeGoals.reduce((total, goal) =>
        total + getStoredGoalAllocationPercent(goal), 0);
      if(totalAllocationPercent <= 0) break;

      let allocated = 0;
      let anyGoalReachedTarget = false;
      activeGoals.forEach(goal => {
        const current = goalBalances.get(goal.id) || 0;
        const goalRemaining = Math.max(0, getGoalSavingsTarget(goal) - current);
        const share = remaining * getStoredGoalAllocationPercent(goal) / totalAllocationPercent;
        const amount = Math.min(goalRemaining, share);
        if(share >= goalRemaining) anyGoalReachedTarget = true;
        goalBalances.set(goal.id, current + amount);
        allocated += amount;
      });
      if(allocated <= 0) break;

      if(!anyGoalReachedTarget) {
        remaining = 0;
        break;
      }
      remaining = Math.max(0, remaining - allocated);
      activeGoals = activeGoals.filter(goal =>
        (goalBalances.get(goal.id) || 0) < getGoalSavingsTarget(goal));
    }

    return { emergencyFund, goalBalances, unallocated: remaining };
  }

  function getGoalStartingSaved(goal) {
    return getSharedSavingsDistribution().goalBalances.get(goal.id) || 0;
  }

  function getEmergencyFundStartingSaved() {
    return getSharedSavingsDistribution().emergencyFund;
  }

  function getEmergencyFundTarget() {
    return state.totalExpenses * getEmergencyFundMonths();
  }

  function getEmergencyFundMonths() {
    if(!state.emergencyFund.enabled) return 0;
    return state.emergencyFund.useCustomTargetMonths
      ? Math.max(0, Math.floor(Number(state.emergencyFund.customTargetMonths) || 0))
      : Math.min(6, Math.max(3, Number(state.emergencyFund.targetMonths) || 3));
  }

  function getEmergencyFundAllocationPercent() {
    const target = getEmergencyFundTarget();
    const saved = getEmergencyFundStartingSaved();
    return target > 0 && saved < target ? 100 : 0;
  }

  function getCurrentPeriodOtherAllocationAmount(allocationPercent) {
    if(getEmergencyFundAllocationPercent() <= 0) {
      return getCurrentPeriodInvestmentRoom() * allocationPercent / 100;
    }

    const room = getCurrentPeriodInvestmentRoom();
    const saved = getEmergencyFundStartingSaved();
    const emergencyRemaining = Math.max(0, getEmergencyFundTarget() - saved);
    const surplus = Math.max(0, room - emergencyRemaining);
    const totalAllocationPercent = state.goals.reduce((total, goal) =>
      total + getStoredGoalAllocationPercent(goal), getStoredRetirementAllocationPercent());
    return totalAllocationPercent > 0
      ? surplus * allocationPercent / totalAllocationPercent
      : 0;
  }

  function getCurrentPeriodEmergencyFundContribution() {
    if(getEmergencyFundAllocationPercent() <= 0) return 0;
    const saved = getEmergencyFundStartingSaved();
    const remaining = Math.max(0, getEmergencyFundTarget() - saved);
    return Math.min(getCurrentPeriodInvestmentRoom(), remaining);
  }

  function isEmergencyFundPriorityActiveForCurrentPeriod() {
    return getEmergencyFundAllocationPercent() > 0 &&
      getCurrentPeriodInvestmentRoom() <=
        Math.max(0, getEmergencyFundTarget() - getEmergencyFundStartingSaved());
  }

  function isGoalPausedForEmergencyFund(goal) {
    const target = getGoalSavingsTarget(goal);
    return getEmergencyFundAllocationPercent() > 0 &&
      (Number(goal.totalCost) || 0) > 0 &&
      target > 0 &&
      getGoalStartingSaved(goal) >= target;
  }

  function getGoalAllocationPercent(goal) {
    const storedPercent = getStoredGoalAllocationPercent(goal);
    if(getEmergencyFundAllocationPercent() <= 0) return storedPercent;
    const room = getCurrentPeriodInvestmentRoom();
    return room > 0
      ? getCurrentPeriodOtherAllocationAmount(storedPercent) / room * 100
      : 0;
  }

  function getAllocationMode() {
    return state.profile?.goalAllocationMode === 'dollar' ? 'dollar' : 'percent';
  }

  function getStoredGoalAllocationPercent(goal) {
    if(getAllocationMode() === 'dollar' &&
      Object.prototype.hasOwnProperty.call(goal, 'allocAmount')) {
      const monthlySavingsRoom = getMonthlySavingsRoom();
      return monthlySavingsRoom > 0
        ? Math.max(0, Number(goal.allocAmount) || 0) / monthlySavingsRoom * 100
        : 0;
    }
    return Math.max(0, Number(goal.allocPercent) || 0);
  }

  function getStoredGoalAllocationAmount(goal) {
    if(Object.prototype.hasOwnProperty.call(goal, 'allocAmount')) {
      return Math.max(0, Number(goal.allocAmount) || 0);
    }
    return getMonthlySavingsRoom() * getStoredGoalAllocationPercent(goal) / 100;
  }

  function getStoredRetirementAllocationPercent() {
    if(getAllocationMode() === 'dollar' &&
      Object.prototype.hasOwnProperty.call(state.retirement, 'allocAmount')) {
      const monthlySavingsRoom = getMonthlySavingsRoom();
      return monthlySavingsRoom > 0
        ? Math.max(0, Number(state.retirement.allocAmount) || 0) / monthlySavingsRoom * 100
        : 0;
    }
    return Math.max(0, Number(state.retirement.allocPercent) || 0);
  }

  function getStoredRetirementAllocationAmount() {
    if(Object.prototype.hasOwnProperty.call(state.retirement, 'allocAmount')) {
      return Math.max(0, Number(state.retirement.allocAmount) || 0);
    }
    return getMonthlySavingsRoom() * getStoredRetirementAllocationPercent() / 100;
  }

  function getRetirementAllocationPercent() {
    const storedPercent = getStoredRetirementAllocationPercent();
    if(getEmergencyFundAllocationPercent() <= 0) return storedPercent;
    const room = getCurrentPeriodInvestmentRoom();
    return room > 0
      ? getCurrentPeriodOtherAllocationAmount(storedPercent) / room * 100
      : 0;
  }

  function getMonthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function getSelectedMonthKey() {
    return selectedMonthKey || getMonthKey(new Date());
  }

  function getPlanningMonths() {
    return availableOneOffMonths();
  }

  function getSelectedMonthBudget() {
    return ensureMonthlyBudget(getSelectedMonthKey());
  }

  function getSelectedMonthCashflow() {
    const budget = getSelectedMonthBudget();
    const monthNet = state.transactions.reduce((total, transaction) => {
      if(transaction.date.slice(0, 7) !== getSelectedMonthKey()) return total;
      const amount = Number(transaction.amount) || 0;
      return total + (transaction.type === 'income' ? amount : -amount);
    }, 0);
    return budget.income - budget.fixedExpenses + monthNet;
  }

  function renderMonthSelectors() {
    const months = getPlanningMonths();
    const currentMonth = getMonthKey(new Date());
    if(!months.includes(getSelectedMonthKey())) selectedMonthKey = currentMonth;
    const selected = getSelectedMonthKey();
    ['plan-month-select', 'cashflow-month-select'].forEach(id => {
      const select = document.getElementById(id);
      if(!select) return;
      select.innerHTML = months.map(month =>
        `<option value="${month}">${formatMonth(month)}${month === currentMonth ? ' (current)' : ''}</option>`
      ).join('');
      select.value = selected;
    });
    const historical = selected !== currentMonth;
    const label = historical ? `${formatMonth(selected)} snapshot` : 'Current month';
    const cashflowNote = document.getElementById('cashflow-month-note');
    const planNote = document.getElementById('plan-month-note');
    if(cashflowNote) cashflowNote.textContent = historical
      ? 'This is a saved snapshot. Switch to the current month to edit income and bills.'
      : 'Changes here update your current monthly plan.';
    if(planNote) planNote.textContent = historical
      ? `${label}. Goal settings remain shared across months.`
      : 'After your plan and one-time activity.';
    document.querySelectorAll('#tab-cashflow input, #tab-cashflow select, #tab-cashflow button').forEach(control => {
      if(control.id === 'cashflow-month-select' || control.id === 'expense-limit-note') return;
      control.disabled = historical;
      control.classList.toggle('opacity-60', historical);
    });
  }

  function changePlanningMonth(monthKey) {
    if(!getPlanningMonths().includes(monthKey)) return;
    selectedMonthKey = monthKey;
    selectedOneOffMonth = monthKey;
    setTransactionDateForMonth(monthKey);
    renderApp();
  }

  function createMonthlyBudget() {
    return {
      income: Number(state.monthlyIncome) || 0,
      fixedExpenses: Number(state.totalExpenses) || 0,
      expenseItems: state.expenses.map(expense => ({
        id: String(expense.id),
        name: String(expense.name),
        amount: Number(expense.amount) || 0
      }))
    };
  }

  function ensureMonthlyBudget(monthKey) {
    const currentMonth = getMonthKey(new Date());
    let budget = state.monthlyBudgets[monthKey];
    let changed = false;
    if(!budget) {
      budget = createMonthlyBudget();
      state.monthlyBudgets[monthKey] = budget;
      changed = true;
    }

    if(monthKey === currentMonth) {
      const income = Number(state.monthlyIncome) || 0;
      const fixedExpenses = Number(state.totalExpenses) || 0;
      const expenseItems = state.expenses.map(expense => ({
        id: String(expense.id),
        name: String(expense.name),
        amount: Number(expense.amount) || 0
      }));
      if(budget.income !== income || budget.fixedExpenses !== fixedExpenses ||
        JSON.stringify(budget.expenseItems) !== JSON.stringify(expenseItems)) changed = true;
      budget.income = income;
      budget.fixedExpenses = fixedExpenses;
      budget.expenseItems = expenseItems;
    }

    if(changed && state.profile) saveData();
    return budget;
  }

  function getDateKey(date) {
    return `${getMonthKey(date)}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function shiftMonth(monthKey, offset) {
    const [year, month] = monthKey.split('-').map(Number);
    const date = new Date(year, month - 1 + offset, 1);
    return getMonthKey(date);
  }

  function formatMonth(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric'
    });
  }

  function getCurrentMonthOneOffNet() {
    const currentMonth = getMonthKey(new Date());
    return state.transactions.reduce((total, transaction) => {
      if(transaction.date.slice(0, 7) !== currentMonth) return total;
      const amount = Number(transaction.amount) || 0;
      return total + (transaction.type === 'income' ? amount : -amount);
    }, 0);
  }

  function getMonthlySavingsRoom() {
    return Math.max(0, state.netCashflow);
  }

  function getCurrentPeriodInvestmentRoom() {
    return Math.max(0, state.currentMonthCashflow);
  }

  function estimateMonthsToGoal(remaining, monthlyContribution, monthlyRate) {
    if(remaining <= 0) return 0;
    if(monthlyContribution <= 0) return Infinity;
    if(monthlyRate <= 0) return Math.ceil(remaining / monthlyContribution);
    return Math.ceil(Math.log((remaining * monthlyRate / monthlyContribution) + 1) / Math.log(1 + monthlyRate));
  }

  function getGoalTimelineMonths(goal) {
    const target = getGoalSavingsTarget(goal);
    const remaining = Math.max(0, target - getGoalStartingSaved(goal));
    const rate = (state.hysaRate / 100) / 12;
    const goalContribution = getMonthlySavingsRoom() *
      (getStoredGoalAllocationPercent(goal) / 100);
    const goalMonths = estimateMonthsToGoal(remaining, goalContribution, rate);
    if(getEmergencyFundAllocationPercent() <= 0) return goalMonths;

    const emergencyRemaining = Math.max(0,
      getEmergencyFundTarget() - getEmergencyFundStartingSaved());
    const emergencyMonths = estimateMonthsToGoal(
      emergencyRemaining,
      getCurrentPeriodInvestmentRoom(),
      rate
    );
    return Number.isFinite(goalMonths) && Number.isFinite(emergencyMonths)
      ? emergencyMonths + Math.max(1, goalMonths)
      : Infinity;
  }

  function formatProjectionOffset(monthsFromNow) {
    if(monthsFromNow <= 0) return 'this month';
    const years = Math.floor(monthsFromNow / 12);
    const months = monthsFromNow % 12;
    const parts = [];
    if(years) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
    if(months) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
    return `${parts.join(' ')} from now`;
  }

  function formatProjectionMonth(monthsFromNow) {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth() + monthsFromNow, 1)
      .toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  function formatGoalTimeline(months) {
    if(!Number.isFinite(months)) return 'Add a monthly amount to see an estimate';
    if(months === 0) return 'Already there';
    if(months < 12) return `About ${months} ${months === 1 ? 'month' : 'months'}`;
    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;
    const duration = `${years} ${years === 1 ? 'year' : 'years'}${remainingMonths ? `, ${remainingMonths} ${remainingMonths === 1 ? 'month' : 'months'}` : ''}`;
    return `About ${duration} — ${months} months total`;
  }

  function getTotalAllocationPercent(excludedGoalId = null, excludeRetirement = false, excludeEmergencyFund = false) {
    if(!excludeEmergencyFund && getEmergencyFundAllocationPercent() > 0) return 100;
    const goalPercent = state.goals.reduce((total, goal) =>
      total + (goal.id === excludedGoalId ? 0 : getStoredGoalAllocationPercent(goal)), 0);
    const retirementPercent = excludeRetirement ? 0 : getStoredRetirementAllocationPercent();
    return goalPercent + retirementPercent;
  }

  function normalizeAllocationPercents() {
    state.goals.forEach(goal => {
      if(getAllocationMode() === 'dollar' &&
        Object.prototype.hasOwnProperty.call(goal, 'allocAmount')) {
        goal.allocAmount = Math.round(Math.max(0, Number(goal.allocAmount) || 0) * 100) / 100;
      } else {
        goal.allocPercent = Math.max(0, Number(goal.allocPercent) || 0);
      }
    });
    if(getAllocationMode() === 'dollar' &&
      Object.prototype.hasOwnProperty.call(state.retirement, 'allocAmount')) {
      state.retirement.allocAmount =
        Math.round(Math.max(0, Number(state.retirement.allocAmount) || 0) * 100) / 100;
    } else {
      state.retirement.allocPercent = Math.max(0, Number(state.retirement.allocPercent) || 0);
    }
    state.emergencyFund.targetMonths = Math.min(6, Math.max(3, Number(state.emergencyFund.targetMonths) || 3));
    state.emergencyFund.customTargetMonths = Math.max(0, Math.floor(Number(state.emergencyFund.customTargetMonths) || 0));
    state.emergencyFund.enabled = state.emergencyFund.enabled !== false;
    state.emergencyFund.useCustomTargetMonths = Boolean(state.emergencyFund.useCustomTargetMonths);
    state.balances.cashSavings = Math.max(0, Number(state.balances.cashSavings) || 0);
    state.emergencyFund.allocPercent = Math.max(0, Number(state.emergencyFund.allocPercent) || 0);
    const total = getTotalAllocationPercent();
    if(total <= 100) return;

    const scale = 100 / total;
    state.goals.forEach(goal => {
      if(getAllocationMode() === 'dollar' &&
        Object.prototype.hasOwnProperty.call(goal, 'allocAmount')) {
        goal.allocAmount = Math.floor(Math.max(0, Number(goal.allocAmount) || 0) * scale * 100) / 100;
      } else {
        goal.allocPercent = Math.floor(Math.max(0, Number(goal.allocPercent) || 0) * scale);
      }
    });
    if(getAllocationMode() === 'dollar' &&
      Object.prototype.hasOwnProperty.call(state.retirement, 'allocAmount')) {
      state.retirement.allocAmount =
        Math.floor(Math.max(0, Number(state.retirement.allocAmount) || 0) * scale * 100) / 100;
    } else {
      state.retirement.allocPercent =
        Math.floor(Math.max(0, Number(state.retirement.allocPercent) || 0) * scale);
    }
    if(getEmergencyFundAllocationPercent() > 0) {
      state.emergencyFund.allocPercent =
        Math.floor(Math.max(0, Number(state.emergencyFund.allocPercent) || 0) * scale);
    }
  }

  function configureRetirementAllocationInput() {
    const input = document.getElementById('ret-alloc-slider');
    if(!input) return;
    const dollarMode = getAllocationMode() === 'dollar';
    input.type = dollarMode ? 'number' : 'range';
    input.step = dollarMode ? '0.01' : '1';
    input.className = dollarMode
      ? 'w-full rounded-lg border border-[#3D2A20] bg-[#0F0A08] p-2 text-sm text-[#FDFBF7]'
      : '';
    input.oninput = () => handleRetirementInput(
      dollarMode ? 'allocAmount' : 'allocPercent',
      input.value
    );
  }

  function updateAllocationControls() {
    configureRetirementAllocationInput();
    const emergencyFundPriorityActive = isEmergencyFundPriorityActiveForCurrentPeriod();
    const total = getTotalAllocationPercent();
    const remaining = Math.max(0, 100 - total);
    const totalLabel = document.getElementById('allocation-total-label');
    const totalBar = document.getElementById('allocation-total-bar');
    const roomLabel = document.getElementById('allocation-room-label');
    const availableEl = document.getElementById('plan-monthly-available');
    updateSavingsAccountDisplay();
    if(totalLabel) totalLabel.innerText = `${Number(total.toFixed(2))}% allocated`;
    const selectedInvestmentRoom = Math.max(0, getSelectedMonthCashflow());
    if(availableEl) availableEl.innerText = `$${selectedInvestmentRoom.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    if(totalBar) totalBar.style.width = `${Math.min(100, total)}%`;
    if(roomLabel) roomLabel.innerText = total > 0
      ? `$${(selectedInvestmentRoom * total / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })} planned so far.`
      : 'This is what’s left after your regular expenses.';
    state.goals.forEach(goal => {
      const percent = getGoalAllocationPercent(goal);
      const storedPercent = getStoredGoalAllocationPercent(goal);
      const availableForGoal = Math.min(100, 100 - getTotalAllocationPercent(goal.id, false, true));
      const allocationInput = document.getElementById(`goal-allocation-${goal.id}`);
      const summary = document.getElementById(`goal-allocation-summary-${goal.id}`);
      if(allocationInput) {
        if(getAllocationMode() === 'dollar') {
          allocationInput.max = String(Math.max(
            getStoredGoalAllocationAmount(goal),
            getMonthlySavingsRoom() * availableForGoal / 100
          ));
          allocationInput.value = String(getStoredGoalAllocationAmount(goal));
        } else {
          allocationInput.max = String(Math.max(storedPercent, availableForGoal));
          allocationInput.value = String(goal.allocPercent || 0);
        }
        allocationInput.disabled = false;
      }
      if(summary) {
        summary.innerText = emergencyFundPriorityActive
          ? storedPercent > 0
            ? 'Paused until your emergency fund is full. Your saved share starts automatically afterward.'
            : 'Paused until your emergency fund is full. Set a share to start this plan afterward.'
          : getAllocationMode() === 'dollar'
            ? `$${formatGoalAmountValue(getStoredGoalAllocationAmount(goal))}/mo planned. ` +
              `$${formatGoalAmountValue(getMonthlySavingsRoom() * Math.max(0, availableForGoal - storedPercent) / 100)}/mo left for other plans.`
            : `$${Math.round(getCurrentPeriodInvestmentRoom() * percent / 100).toLocaleString()} available this month. ` +
              `${Number(Math.max(0, availableForGoal - percent).toFixed(2))}% left for other plans.`;
        summary.classList.toggle('text-red-300', emergencyFundPriorityActive);
        summary.classList.toggle('text-[#A38A7E]', !emergencyFundPriorityActive);
      }
    });

    const retirementPercent = getRetirementAllocationPercent();
    const storedRetirementPercent = getStoredRetirementAllocationPercent();
    const availableForRetirement = Math.min(100, 100 - getTotalAllocationPercent(null, true, true));
    const retirementSlider = document.getElementById('ret-alloc-slider');
    const retirementSummary = document.getElementById('ret-allocation-summary');
    if(retirementSlider) {
      if(getAllocationMode() === 'dollar') {
        retirementSlider.max = String(Math.max(
          getStoredRetirementAllocationAmount(),
          getMonthlySavingsRoom() * availableForRetirement / 100
        ));
        retirementSlider.value = String(getStoredRetirementAllocationAmount());
      } else {
        retirementSlider.max = String(Math.max(storedRetirementPercent, availableForRetirement));
        retirementSlider.value = String(state.retirement.allocPercent || 0);
      }
      retirementSlider.disabled = false;
    }
    if(retirementSummary) {
      retirementSummary.innerText = emergencyFundPriorityActive
        ? storedRetirementPercent > 0
          ? 'Paused until your emergency fund is full. Your saved share starts automatically afterward.'
          : 'Paused until your emergency fund is full. Set a share to start retirement afterward.'
        : retirementPercent === 0
          ? 'Retirement contributions are turned off.'
          : getAllocationMode() === 'dollar'
            ? `$${formatGoalAmountValue(getStoredRetirementAllocationAmount())}/mo planned. ` +
              `$${formatGoalAmountValue(getMonthlySavingsRoom() * Math.max(0, availableForRetirement - storedRetirementPercent) / 100)}/mo left for other plans.`
            : `$${Math.round(getCurrentPeriodInvestmentRoom() * retirementPercent / 100).toLocaleString()} available this month. ` +
              `${Number(Math.max(0, availableForRetirement - retirementPercent).toFixed(2))}% left for other plans.`;
      retirementSummary.classList.toggle('text-red-300', emergencyFundPriorityActive);
      retirementSummary.classList.toggle('text-[#A38A7E]', !emergencyFundPriorityActive);
    }
    updateEmergencyFundDisplay();
  }

  async function loadSavedData() {
    let saved = localStorage.getItem(storageKey);
    const preferences = window.Capacitor?.Plugins?.Preferences;
    if(preferences?.get) {
      try {
        const nativeResult = await preferences.get({ key: storageKey });
        if(nativeResult.value) saved = nativeResult.value;
      } catch(storageError) {
        console.error('Unable to read AssetGoal data from native storage.', storageError);
      }
    }
    if(saved) {
      try {
        const parsed = JSON.parse(saved);
        state.isPro = parsed.isPro || false;
        state.soundEnabled = parsed.soundEnabled !== false;
        lastSavedAt = typeof parsed.lastSavedAt === 'string' ? parsed.lastSavedAt : null;
        if(parsed.profile && typeof parsed.profile.name === 'string' &&
          typeof parsed.profile.createdAt === 'string') {
          const hasSetupProgress = typeof parsed.profile.setupStep === 'string';
          state.profile = {
            ...parsed.profile,
            email: typeof parsed.profile.email === 'string' ? parsed.profile.email : '',
            colorScheme: Object.prototype.hasOwnProperty.call(colorSchemes, parsed.profile.colorScheme)
              ? parsed.profile.colorScheme
              : legacyColorSchemes[parsed.profile.colorScheme] || defaultColorScheme,
            setupComplete: parsed.profile.setupComplete === true ||
              (!hasSetupProgress && parsed.profile.setupComplete !== false)
          };
        }
        state.hysaRate = parsed.hysaRate !== undefined ? parsed.hysaRate : 4.5;
        state.chartHorizonYears = parsed.chartHorizonYears || 3;
        state.monthlyIncome = Number.isFinite(Number(parsed.monthlyIncome))
          ? Number(parsed.monthlyIncome)
          : 0;
        state.payPeriodsPerYear = [12, 24, 26, 52].includes(Number(parsed.payPeriodsPerYear))
          ? Number(parsed.payPeriodsPerYear)
          : 26;
        state.paycheckAmount = parsed.paycheckAmount !== undefined
          ? parsed.paycheckAmount
          : state.monthlyIncome;
        if(Array.isArray(parsed.paycheckAmounts)) {
          state.paycheckAmounts = Array.from({ length: 4 }, (_, index) => {
            const amount = parsed.paycheckAmounts[index];
            return amount !== '' && Number.isFinite(Number(amount)) && Number(amount) >= 0
              ? Number(amount)
              : '';
          });
        }
        if(Array.isArray(parsed.transactions)) {
          state.transactions = parsed.transactions.filter(transaction =>
            transaction &&
            Number.isFinite(Number(transaction.id)) &&
            typeof transaction.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(transaction.date) &&
            ['income', 'expense'].includes(transaction.type) &&
            Number.isFinite(Number(transaction.amount)) &&
            Number(transaction.amount) > 0
          );
        }
        if(parsed.monthlyBudgets && typeof parsed.monthlyBudgets === 'object' && !Array.isArray(parsed.monthlyBudgets)) {
          state.monthlyBudgets = Object.fromEntries(Object.entries(parsed.monthlyBudgets)
            .filter(([monthKey, budget]) =>
              /^\d{4}-\d{2}$/.test(monthKey) &&
              budget &&
              Number.isFinite(Number(budget.income)) &&
              Number.isFinite(Number(budget.fixedExpenses))
            )
            .map(([monthKey, budget]) => [monthKey, {
              income: Number(budget.income),
              fixedExpenses: Number(budget.fixedExpenses),
              expenseItems: Array.isArray(budget.expenseItems)
                ? budget.expenseItems.filter(expense =>
                  expense &&
                  typeof expense.name === 'string' &&
                  Number.isFinite(Number(expense.amount)) &&
                  Number(expense.amount) >= 0
                ).map(expense => ({
                  id: String(expense.id || expense.name),
                  name: expense.name,
                  amount: Number(expense.amount)
                }))
                : [],
              allocations: Array.isArray(budget.allocations) ? budget.allocations.filter(allocation =>
                allocation &&
                typeof allocation.id === 'string' &&
                typeof allocation.name === 'string' &&
                Number.isFinite(Number(allocation.amount)) &&
                Number(allocation.amount) >= 0 &&
                ['goal', 'retirement', 'other'].includes(allocation.type)
              ).map(allocation => ({
                id: allocation.id,
                type: allocation.type,
                goalId: allocation.goalId,
                name: allocation.name,
                amount: Number(allocation.amount)
              })) : []
            }]));
        }
        if(parsed.expenses && Array.isArray(parsed.expenses)) state.expenses = parsed.expenses;
        if(parsed.variableExpenses && typeof parsed.variableExpenses === 'object') {
          state.variableExpenses = { ...state.variableExpenses, ...parsed.variableExpenses };
        }
        if(parsed.debt && typeof parsed.debt === 'object') state.debt = { ...state.debt, ...parsed.debt };
        if(parsed.balances && typeof parsed.balances === 'object') state.balances = { ...state.balances, ...parsed.balances };
        if(parsed.emergencyFund && typeof parsed.emergencyFund === 'object') {
          state.emergencyFund = { ...state.emergencyFund, ...parsed.emergencyFund };
        } else {
          state.emergencyFund.enabled = true;
        }
        if(parsed.retirement) state.retirement = parsed.retirement;
        if(Array.isArray(parsed.goals)) {
          state.goals = parsed.goals.map(goal => {
            if(!goal) return goal;
            const isLegacyGeneralDefault = goal &&
              goal.type === 'general' &&
              ((Number(goal.downPercent) === 10 && Number(goal.loanTermMonths) === 60 &&
                Number(goal.interestRate) === 6.5) ||
                (Number(goal.downPercent) === 100 && Number(goal.loanTermMonths) === 0 &&
                  Number(goal.interestRate) === 6.5) ||
                (Number(goal.downPercent) === 100 && Number(goal.loanTermMonths) === 60 &&
                  Number(goal.interestRate) === 0));
            const normalizedGoal = isLegacyGeneralDefault
              ? { ...goal, downPercent: 100, loanTermMonths: 0, interestRate: 0 }
              : goal;
            return {
              ...normalizedGoal,
              downPercent: Math.min(100, Math.max(0, Number(normalizedGoal.downPercent) || 0))
            };
          });
        }
        if(parsed.squadGoalId !== undefined && parsed.squadGoalId !== null) {
          state.squadGoalId = parsed.squadGoalId;
        }
        const hasLegacySavedAmounts = Object.prototype.hasOwnProperty.call(state.emergencyFund, 'startingSaved') ||
          state.goals.some(goal => Object.prototype.hasOwnProperty.call(goal, 'startingSaved'));
        state.balances.cashSavings = Math.max(0, Number(state.balances.cashSavings) || 0) +
          Math.max(0, Number(state.emergencyFund.startingSaved) || 0) +
          state.goals.reduce((total, goal) =>
            total + Math.max(0, Number(goal.startingSaved) || 0), 0);
        delete state.emergencyFund.startingSaved;
        state.goals.forEach(goal => delete goal.startingSaved);
        normalizeAllocationPercents();
        if(hasLegacySavedAmounts) saveData();
      } catch(e) { console.error(e); }
    }
  }

  function getCurrentSavedData() {
    return {
      isPro: state.isPro,
      soundEnabled: state.soundEnabled,
      lastSavedAt,
      profile: state.profile,
      hysaRate: state.hysaRate,
      chartHorizonYears: state.chartHorizonYears,
      monthlyIncome: state.monthlyIncome,
      paycheckAmount: state.paycheckAmount,
      payPeriodsPerYear: state.payPeriodsPerYear,
      paycheckAmounts: state.paycheckAmounts,
      transactions: state.transactions,
      monthlyBudgets: state.monthlyBudgets,
      squadGoalId: state.squadGoalId,
      expenses: state.expenses,
      variableExpenses: state.variableExpenses,
      debt: state.debt,
      balances: state.balances,
      emergencyFund: state.emergencyFund,
      retirement: state.retirement,
      goals: state.goals
    };
  }

  function saveData() {
    if(deletingAllData || replacingDeviceDataWithCloud) return;
    lastSavedAt = new Date().toISOString();
    const serialized = JSON.stringify(getCurrentSavedData());
    localStorage.setItem(storageKey, serialized);
    localStorage.setItem('assetgoal_autobackup_v1', serialized);
    queueAccountSync(serialized);
    const preferences = window.Capacitor?.Plugins?.Preferences;
    if(preferences?.set) {
      nativeSaveQueue = nativeSaveQueue
        .then(() => preferences.set({ key: storageKey, value: serialized }))
        .catch(storageError => {
          console.error('Unable to save AssetGoal data to native storage.', storageError);
        });
    }
  }

  function setAccountSyncStatus(message, isError = false) {
    const status = document.getElementById('sync-status');
    if(!status) return;
    status.textContent = message;
    status.classList.toggle('text-red-300', isError);
    status.classList.toggle('text-[#A38A7E]', !isError);
  }

  function setOnboardingAccountStatus(message, isError = false) {
    const status = document.getElementById('onboarding-account-status');
    if(!status) return;
    status.textContent = message;
    status.classList.toggle('text-red-300', isError);
    status.classList.toggle('text-[#A38A7E]', !isError);
  }

  function setAccountAuthStatus(form, message, isError = false) {
    if(form.id === 'onboarding-account-form') {
      setOnboardingAccountStatus(message, isError);
      return;
    }
    setAccountSyncStatus(message, isError);
  }

  function setCurrentAccountStatus(message, isError = false) {
    const onboardingStep = document.getElementById('onboarding-account-step');
    if(onboardingStep && !onboardingStep.classList.contains('hidden')) {
      setOnboardingAccountStatus(message, isError);
      return;
    }
    setAccountSyncStatus(message, isError);
  }

  function renderAccountSync() {
    const form = document.getElementById('sync-auth-form');
    if(!form) return;
    const configured = Boolean(supabaseClient);
    const signedIn = Boolean(syncAccount);
    const recoveringPassword = accountPasswordRecovery;
    form.classList.toggle('hidden', !configured || signedIn || recoveringPassword);
    document.getElementById('sync-password-recovery-form').classList.toggle('hidden', !recoveringPassword);
    document.getElementById('sync-signout').classList.toggle('hidden', !signedIn || recoveringPassword);
    document.getElementById('sync-signout').disabled = accountSyncBusy;
    document.getElementById('sync-retry').classList.toggle('hidden', !signedIn || accountSyncReady || accountSyncBusy || recoveringPassword);
    document.getElementById('sync-check-updates').classList.toggle('hidden', !signedIn || !accountSyncReady || accountSyncBusy || recoveringPassword);
    document.getElementById('sync-reset-password').classList.toggle('hidden', !configured || signedIn || recoveringPassword);
    document.getElementById('sync-setup-note').classList.toggle('hidden', configured);
    document.getElementById('sync-account-label').textContent = recoveringPassword
      ? 'Choose a new password for your account.'
      : signedIn
      ? `Signed in as ${syncAccount.email || 'your account'}.`
      : 'Create an account or sign in to sync your data with your other devices.';
    document.getElementById('profile-storage-label').textContent = signedIn && accountSyncReady
      ? 'Account sync is on'
      : 'Data is saved on this device';
    if(configured && !signedIn && !document.getElementById('sync-status').textContent) {
      setAccountSyncStatus('Your data is saved on this device until you sign in.');
    }
  }

  function getSyncComparableData(data) {
    const comparable = JSON.parse(JSON.stringify(data));
    delete comparable.isPro;
    delete comparable.lastSavedAt;
    return comparable;
  }

  function sortSyncKeys(value) {
    if(Array.isArray(value)) return value.map(sortSyncKeys);
    if(!value || typeof value !== 'object') return value;
    return Object.keys(value).sort().reduce((sorted, key) => {
      sorted[key] = sortSyncKeys(value[key]);
      return sorted;
    }, {});
  }

  function areSyncStatesEqual(first, second) {
    return getSyncComparableSerializedData(first) === getSyncComparableSerializedData(second);
  }

  function getSyncComparableSerializedData(data) {
    return JSON.stringify(sortSyncKeys(getSyncComparableData(data)));
  }

  function hasSavedDeviceData() {
    return Boolean(localStorage.getItem(storageKey) || lastSavedAt || state.profile);
  }

  async function uploadAccountData(serialized) {
    if(!supabaseClient || !syncAccount) return;
    const data = JSON.parse(serialized);
    delete data.isPro;
    const previousUpload = accountSyncQueue;
    accountSyncQueue = previousUpload.catch(() => {}).then(async () => {
      setAccountSyncStatus('Syncing your data…');
      const { error } = await supabaseClient
        .from(accountSyncTable)
        .upsert({ user_id: syncAccount.id, data }, { onConflict: 'user_id' });
      if(error) throw error;
      setAccountSyncStatus(`Synced ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`);
    });
    await accountSyncQueue;
  }

  function queueAccountSync(serialized) {
    if(!supabaseClient || !syncAccount || !accountSyncReady) return;
    clearTimeout(accountSyncTimer);
    queuedAccountSyncData = serialized;
    accountSyncTimer = setTimeout(() => {
      accountSyncTimer = null;
      const dataToUpload = queuedAccountSyncData;
      queuedAccountSyncData = null;
      if(!dataToUpload) return;
      uploadAccountData(dataToUpload).catch(syncError => {
        console.error('Unable to sync AssetGoal data to the account.', syncError);
        setAccountSyncStatus('Saved on this device, but cloud sync failed. Check your connection and try again.', true);
      });
    }, 700);
  }

  async function flushQueuedAccountSync() {
    if(!accountSyncTimer || !queuedAccountSyncData) return;
    clearTimeout(accountSyncTimer);
    accountSyncTimer = null;
    const dataToUpload = queuedAccountSyncData;
    queuedAccountSyncData = null;
    try {
      await uploadAccountData(dataToUpload);
    } catch(syncError) {
      console.error('Unable to sync AssetGoal data when the app was backgrounded.', syncError);
      setAccountSyncStatus('Saved on this device, but cloud sync failed. Check your connection and try again.', true);
    }
  }

  async function storeAccountDataLocally(data) {
    const localData = { ...data, isPro: state.isPro };
    if(typeof localData.lastSavedAt !== 'string') localData.lastSavedAt = new Date().toISOString();
    const serialized = JSON.stringify(localData);
    localStorage.setItem(storageKey, serialized);
    localStorage.setItem('assetgoal_autobackup_v1', serialized);
    const preferences = window.Capacitor?.Plugins?.Preferences;
    if(preferences?.set) await preferences.set({ key: storageKey, value: serialized });
  }

  async function syncAccountData({ preferCloud = false } = {}) {
    if(!supabaseClient || !syncAccount) return;
    accountSyncReady = false;
    clearTimeout(accountSyncTimer);
    accountSyncTimer = null;
    queuedAccountSyncData = null;
    renderAccountSync();
    await accountSyncQueue.catch(syncError => {
      console.error('A queued account sync failed before checking for updates.', syncError);
    });
    const { data: row, error } = await supabaseClient
      .from(accountSyncTable)
      .select('data')
      .eq('user_id', syncAccount.id)
      .maybeSingle();
    if(error) throw error;
    if(!row) {
      if(hasSavedDeviceData()) {
        await uploadAccountData(JSON.stringify(getCurrentSavedData()));
      } else {
        setAccountSyncStatus('Signed in. Your data will sync after you create your profile.');
      }
      accountSyncReady = true;
      renderAccountSync();
      return;
    }
    if(!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) {
      throw new Error('The saved cloud data is not in the expected format.');
    }

    const localData = getCurrentSavedData();
    const hasLocalData = hasSavedDeviceData();
    const cloudSnapshot = `${syncAccount.id}:${getSyncComparableSerializedData(row.data)}`;
    if(hasLocalData && areSyncStatesEqual(localData, row.data)) {
      if(localStorage.getItem(adoptedCloudSnapshotKey) === cloudSnapshot) {
        localStorage.removeItem(adoptedCloudSnapshotKey);
      }
      setAccountSyncStatus('Your account and this device are synced.');
      accountSyncReady = true;
      renderAccountSync();
      return;
    }
    if(hasLocalData && preferCloud && localStorage.getItem(adoptedCloudSnapshotKey) === cloudSnapshot) {
      setAccountSyncStatus('Your account data is already loaded on this device.');
      accountSyncReady = true;
      renderAccountSync();
      return;
    }
    if(hasLocalData) {
      if(!preferCloud && localStorage.getItem(adoptedCloudSnapshotKey) === cloudSnapshot) {
        await uploadAccountData(JSON.stringify(localData));
        localStorage.removeItem(adoptedCloudSnapshotKey);
        setAccountSyncStatus('Your account data was loaded and synced.');
        accountSyncReady = true;
        renderAccountSync();
        return;
      }
      if(!preferCloud) {
        const useLocalData = await askWhichAccountDataToKeep();
        if(useLocalData) {
          await uploadAccountData(JSON.stringify(localData));
          accountSyncReady = true;
          renderAccountSync();
          setAccountSyncStatus('Your device data replaced the account data and is synced.');
          return;
        }
      }
    }

    replacingDeviceDataWithCloud = true;
    try {
      await storeAccountDataLocally(row.data);
      localStorage.setItem(adoptedCloudSnapshotKey, cloudSnapshot);
    } catch(storageError) {
      replacingDeviceDataWithCloud = false;
      throw storageError;
    }
    accountSyncReady = true;
    renderAccountSync();
    setAccountSyncStatus('Loaded your account data on this device. Reloading…');
    window.location.reload();
    return true;
  }

  function chooseAccountDataConflict(useLocalData) {
    if(!accountDataConflictResolver) return;
    const resolve = accountDataConflictResolver;
    accountDataConflictResolver = null;
    document.getElementById('account-data-conflict-dialog').close();
    resolve(useLocalData);
  }

  function askWhichAccountDataToKeep() {
    return new Promise(resolve => {
      accountDataConflictResolver = resolve;
      document.getElementById('account-data-conflict-dialog').showModal();
    });
  }

  async function handleNativeOAuthCallback(event) {
    if(!event?.url) return;
    let callbackUrl;
    try {
      callbackUrl = new URL(event.url);
    } catch(parseError) {
      console.warn('Ignoring an invalid native sign-in callback URL.', parseError);
      return;
    }
    if(callbackUrl.protocol !== 'com.assetgoal.app:' || callbackUrl.hostname !== 'auth' || callbackUrl.pathname !== '/callback') return;

    const browser = window.Capacitor?.Plugins?.Browser;
    if(browser?.close) {
      try {
        await browser.close();
      } catch(closeError) {
        console.warn('Unable to close the Google sign-in browser.', closeError);
      }
    }

    const oauthError = callbackUrl.searchParams.get('error_description') || callbackUrl.searchParams.get('error');
    if(oauthError) {
      setCurrentAccountStatus(oauthError, true);
      return;
    }
    const code = callbackUrl.searchParams.get('code');
    if(!code || code === lastNativeOAuthCode) return;
    lastNativeOAuthCode = code;

    accountSyncBusy = true;
    renderAccountSync();
    try {
      const { data, error } = await supabaseClient.auth.exchangeCodeForSession(code);
      if(error) throw error;
      syncAccount = data.session?.user || null;
      if(!syncAccount) throw new Error('Google sign-in did not return an account session.');
      await syncAccountData({ preferCloud: true });
      if(!document.getElementById('onboarding-account-step').classList.contains('hidden')) {
        finishOnboarding();
      } else if(state.profile && !state.profile.setupComplete) {
        startSetupGuide();
      }
    } catch(authError) {
      console.error('Google sign-in callback failed.', authError);
      setCurrentAccountStatus(authError.message || 'Google sign-in could not be completed. Please try again.', true);
    } finally {
      accountSyncBusy = false;
      renderAccountSync();
    }
  }

  async function registerNativeOAuthListener() {
    const app = window.Capacitor?.Plugins?.App;
    if(!app?.addListener || !app?.getLaunchUrl) {
      throw new Error('The native app callback plugin is unavailable. Rebuild and sync the Capacitor app.');
    }
    await app.addListener('appUrlOpen', handleNativeOAuthCallback);
    const launch = await app.getLaunchUrl();
    if(launch?.url) await handleNativeOAuthCallback({ url: launch.url });
  }

  async function initializeAccountSync() {
    const config = window.ASSETGOAL_SYNC_CONFIG || {};
    if(!config.url || !config.anonKey) {
      renderAccountSync();
      if(window.ASSETGOAL_SYNC_CONFIG && (config.url || config.anonKey)) {
        setAccountSyncStatus('Sync setup is incomplete. Your local data is unaffected.', true);
      }
      return;
    }

    try {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      supabaseClient = createClient(config.url, config.anonKey, {
        auth: { flowType: 'pkce' }
      });
      const { data, error } = await supabaseClient.auth.getSession();
      if(error) throw error;
      syncAccount = data.session?.user || null;
      supabaseClient.auth.onAuthStateChange((event, session) => {
        if(event === 'PASSWORD_RECOVERY') accountPasswordRecovery = true;
        if(event === 'SIGNED_OUT') accountPasswordRecovery = false;
        syncAccount = session?.user || null;
        if(!syncAccount) accountSyncReady = false;
        renderAccountSync();
      });
      if(window.Capacitor?.isNativePlatform?.()) await registerNativeOAuthListener();
      renderAccountSync();
      if(syncAccount) {
        accountSyncBusy = true;
        renderAccountSync();
        try {
          await syncAccountData({ preferCloud: true });
        } catch(syncError) {
          console.error('Unable to load AssetGoal account data.', syncError);
          setAccountSyncStatus('Signed in, but cloud sync failed. Your data on this device is unchanged.', true);
        } finally {
          accountSyncBusy = false;
          renderAccountSync();
        }
      }
    } catch(syncError) {
      console.error('Unable to initialize account sync.', syncError);
      setAccountSyncStatus('Could not connect to account sync. Your local data is unaffected.', true);
      renderAccountSync();
    }
  }

  async function signInWithGoogle() {
    if(!supabaseClient) {
      setCurrentAccountStatus('Account setup is not connected yet. You can finish setup and try again later.', true);
      return;
    }
    if(accountSyncBusy) {
      setCurrentAccountStatus('Please wait for the current account request to finish.');
      return;
    }
    const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
    accountSyncBusy = true;
    renderAccountSync();
    try {
      const { data, error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: isNative ? nativeOAuthRedirectUrl : `${window.location.origin}${window.location.pathname}`,
          skipBrowserRedirect: isNative,
          queryParams: { prompt: 'select_account' }
        }
      });
      if(error) throw error;
      if(isNative) {
        const browser = window.Capacitor?.Plugins?.Browser;
        if(!data.url || !browser?.open) {
          throw new Error('The native sign-in browser is unavailable. Rebuild and sync the Capacitor app.');
        }
        await browser.open({ url: data.url });
        setCurrentAccountStatus('Continue with Google in the browser. AssetGoal will reopen when sign-in finishes.');
      }
    } catch(authError) {
      console.error('Google sign-in could not be started.', authError);
      setCurrentAccountStatus(authError.message || 'Google sign-in could not be started. Please try again.', true);
    } finally {
      accountSyncBusy = false;
      renderAccountSync();
    }
  }

  async function handleAccountAuth(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if(!supabaseClient) {
      setAccountAuthStatus(form, 'Account setup is not connected yet. You can finish setup and try again later.', true);
      return;
    }
    if(accountSyncBusy) {
      setAccountAuthStatus(form, 'Please wait for the current account request to finish.');
      return;
    }
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const action = form.id === 'onboarding-account-form'
      ? event.submitter?.value || form.dataset.authAction || 'signup'
      : event.submitter?.value;
    accountSyncBusy = true;
    try {
      setAccountAuthStatus(form, action === 'signup' ? 'Creating your account…' : 'Signing in…');
      const result = action === 'signup'
        ? await supabaseClient.auth.signUp({ email, password })
        : await supabaseClient.auth.signInWithPassword({ email, password });
      if(result.error) throw result.error;
      syncAccount = result.data.session?.user || null;
      accountSyncReady = false;
      renderAccountSync();
      if(!result.data.session) {
        if(form.id === 'onboarding-account-form' && action === 'signup') {
          setAccountAuthStatus(form, 'Account created. Confirm the email on your phone, then return here, enter your password, and choose Sign in to sync this device.');
          form.dataset.authAction = 'signin';
          document.getElementById('onboarding-create-account').classList.add('hidden');
          document.getElementById('onboarding-sign-in').classList.remove('hidden');
          document.getElementById('onboarding-continue-button').textContent = 'Continue to setup';
          form.elements.password.value = '';
        } else {
          setAccountAuthStatus(form, 'Check your email to confirm your account, then sign in here.');
        }
        return;
      }
      const accountDataReloading = await syncAccountData({ preferCloud: action !== 'signup' });
      if(form.id === 'onboarding-account-form') {
        if(action === 'signin') {
          if(!accountDataReloading) finishOnboarding(true);
        } else {
          setOnboardingAccountStatus('Your account is confirmed and this device is synced. Continue to set up AssetGoal.');
          form.classList.add('hidden');
          document.getElementById('onboarding-continue-button').textContent = 'Continue to setup';
        }
      } else if(state.profile && !state.profile.setupComplete) {
        startSetupGuide();
      }
      form.elements.password.value = '';
    } catch(authError) {
      console.error('Account sign-in or creation failed.', authError);
      setAccountAuthStatus(form, authError.message || 'Account access failed. Check your details and try again.', true);
    } finally {
      accountSyncBusy = false;
      renderAccountSync();
    }
  }

  async function checkAccountUpdates() {
    if(!supabaseClient || !syncAccount || !accountSyncReady || accountSyncBusy) return;
    accountSyncBusy = true;
    renderAccountSync();
    try {
      await syncAccountData();
    } catch(syncError) {
      console.error('Unable to check for AssetGoal account updates.', syncError);
      setAccountSyncStatus('Could not check for updates. Your device data is unchanged; try again.', true);
    } finally {
      accountSyncBusy = false;
      renderAccountSync();
    }
  }

  async function resetAccountPassword() {
    if(!supabaseClient) return;
    const email = document.getElementById('sync-email').value.trim();
    if(!email) {
      setAccountSyncStatus('Enter your email first, then choose Forgot password.');
      return;
    }
    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.href.split('?')[0]
      });
      if(error) throw error;
      setAccountSyncStatus('If an account exists for that email, a password reset link is on its way.');
    } catch(resetError) {
      console.error('Unable to send the account password reset email.', resetError);
      setAccountSyncStatus(resetError.message || 'Could not send a reset email. Try again later.', true);
    }
  }

  async function saveAccountPassword(event) {
    event.preventDefault();
    if(!supabaseClient || !accountPasswordRecovery) return;
    const password = event.currentTarget.elements.password.value;
    try {
      const { error } = await supabaseClient.auth.updateUser({ password });
      if(error) throw error;
      accountPasswordRecovery = false;
      event.currentTarget.reset();
      renderAccountSync();
      setAccountSyncStatus('Your password has been updated.');
    } catch(passwordError) {
      console.error('Unable to update the AssetGoal account password.', passwordError);
      setAccountSyncStatus(passwordError.message || 'Could not update your password. Try again.', true);
    }
  }

  async function retryAccountSync() {
    if(!supabaseClient || !syncAccount || accountSyncBusy) return;
    accountSyncBusy = true;
    try {
      await syncAccountData({ preferCloud: true });
    } catch(syncError) {
      console.error('Unable to retry AssetGoal account sync.', syncError);
      setAccountSyncStatus('Could not sync yet. Your device data is unchanged; check your connection and retry.', true);
    } finally {
      accountSyncBusy = false;
      renderAccountSync();
    }
  }

  async function signOutOfAccount() {
    if(!supabaseClient || !syncAccount || accountSyncBusy) return;
    try {
      clearTimeout(accountSyncTimer);
      accountSyncTimer = null;
      queuedAccountSyncData = null;
      if(accountSyncReady && hasSavedDeviceData()) {
        await uploadAccountData(JSON.stringify(getCurrentSavedData()));
      }
      const { error } = await supabaseClient.auth.signOut();
      if(error) throw error;
      syncAccount = null;
      accountSyncReady = false;
      renderAccountSync();
      setAccountSyncStatus('Signed out. Your data remains saved on this device.');
    } catch(signOutError) {
      console.error('Unable to sign out of the AssetGoal account.', signOutError);
      setAccountSyncStatus(signOutError.message || 'Could not safely finish signing out. Try again.', true);
    }
  }

  function renderProfile() {
    const nameInput = document.getElementById('profile-name');
    const createdDate = document.getElementById('profile-created-date');
    document.getElementById('profile-app-version').textContent = `AssetGoal version ${APP_VERSION}`;
    updateSoundToggle();
    applyColorScheme();
    renderColorSchemeControl();
    document.getElementById('profile-allocation-mode').value = getAllocationMode();
    document.getElementById('profile-plan-status').textContent = state.isPro ? 'Pro' : 'Free';
    document.getElementById('profile-setup-status').textContent = !state.profile
      ? 'Not started'
      : state.profile.setupComplete ? 'Complete' : 'In progress';
    const checkInMonth = getMonthKey(new Date());
    document.getElementById('profile-checkin-status').textContent =
      state.profile?.lastCheckInMonth === checkInMonth
        ? 'You checked your plan this month.'
        : 'A monthly check-in helps keep your numbers up to date.';
    document.getElementById('profile-goal-count').textContent =
      `${state.goals.length} ${state.goals.length === 1 ? 'goal' : 'goals'}`;
    document.getElementById('profile-bill-count').textContent =
      `${state.expenses.length} ${state.expenses.length === 1 ? 'bill' : 'bills'}`;
    document.getElementById('profile-activity-count').textContent =
      `${state.transactions.length} ${state.transactions.length === 1 ? 'entry' : 'entries'}`;
    const saveStatus = document.getElementById('profile-save-status');
    if(saveStatus) {
      const savedDate = lastSavedAt ? new Date(lastSavedAt) : null;
      saveStatus.textContent = savedDate && !Number.isNaN(savedDate.getTime())
        ? `Last saved ${savedDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
        : 'Your changes are saved on this device.';
    }
    if(!state.profile) {
      nameInput.value = '';
      createdDate.textContent = '';
      return;
    }

    if(document.activeElement !== nameInput) nameInput.value = state.profile.name;
    const createdAt = new Date(state.profile.createdAt);
    createdDate.textContent = Number.isNaN(createdAt.getTime())
      ? 'Profile creation date unavailable.'
      : `Profile created ${createdAt.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}`;
  }

  function completeMonthlyCheckIn() {
    if(!state.profile) return;
    state.profile.lastCheckInMonth = getMonthKey(new Date());
    saveData();
    renderProfile();
    playAppSound('success');
  }

  function setAllocationMode(mode) {
    if(!['percent', 'dollar'].includes(mode) || !state.profile) return;
    const previousGoals = state.goals.map(goal => ({ ...goal }));
    const previousRetirement = { ...state.retirement };
    const previousMode = getAllocationMode();
    const monthlySavingsRoom = getMonthlySavingsRoom();

    if(mode === 'dollar' && previousMode !== 'dollar') {
      state.goals.forEach(goal => {
        goal.allocAmount = Math.round(monthlySavingsRoom * getStoredGoalAllocationPercent(goal)) / 100;
      });
      state.retirement.allocAmount =
        Math.round(monthlySavingsRoom * getStoredRetirementAllocationPercent()) / 100;
    } else if(mode === 'percent' && previousMode !== 'percent' && monthlySavingsRoom > 0) {
      state.goals.forEach(goal => {
        goal.allocPercent = getStoredGoalAllocationAmount(goal) / monthlySavingsRoom * 100;
      });
      state.retirement.allocPercent =
        getStoredRetirementAllocationAmount() / monthlySavingsRoom * 100;
    }
    state.profile.goalAllocationMode = mode;

    try {
      saveData();
    } catch(storageError) {
      state.goals = previousGoals;
      state.retirement = previousRetirement;
      state.profile.goalAllocationMode = previousMode;
      console.error('Unable to save the contribution preference.', storageError);
      const error = document.getElementById('profile-allocation-mode-error');
      error.textContent = 'We couldn’t save this preference in your browser. Check your browser storage settings and try again.';
      error.classList.remove('hidden');
      renderProfile();
      return;
    }

    document.getElementById('profile-allocation-mode-error').classList.add('hidden');
    renderProfile();
    renderGoalsList();
    updateSummaryDisplays();
  }

  function exportAppData() {
    const backup = {
      exportedAt: new Date().toISOString(),
      appVersion: APP_VERSION,
      data: JSON.parse(localStorage.getItem(storageKey) || '{}')
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `assetgoal-backup-${getMonthKey(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importAppData(event) {
    const input = event.target;
    const error = document.getElementById('profile-data-error');
    error.classList.add('hidden');
    const file = input.files?.[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const importedData = parsed && typeof parsed.data === 'object' && parsed.data !== null
          ? parsed.data
          : parsed;
        if(!importedData || typeof importedData !== 'object' || Array.isArray(importedData)) {
          throw new Error('Backup data must be an object.');
        }
        if(importedData.profile !== null && importedData.profile !== undefined &&
          (typeof importedData.profile !== 'object' || typeof importedData.profile.name !== 'string')) {
          throw new Error('The backup profile is not valid.');
        }
        const serialized = JSON.stringify(importedData);
        localStorage.setItem(storageKey, serialized);
        localStorage.setItem('assetgoal_autobackup_v1', serialized);
        const preferences = window.Capacitor?.Plugins?.Preferences;
        if(preferences?.set) await preferences.set({ key: storageKey, value: serialized });
        window.location.reload();
      } catch(importError) {
        console.error('Unable to restore AssetGoal backup.', importError);
        error.textContent = 'That backup could not be restored. Choose an AssetGoal JSON backup file.';
        error.classList.remove('hidden');
        input.value = '';
      }
    };
    reader.onerror = () => {
      error.textContent = 'We couldn’t read that backup file. Try downloading it again.';
      error.classList.remove('hidden');
      input.value = '';
    };
    reader.readAsText(file);
  }

  function exportSpreadsheetData() {
    const currentMonth = getMonthKey(new Date());
    const monthKeys = [];
    for(let offset = 0; offset < 12; offset++) {
      const date = new Date(new Date().getFullYear(), new Date().getMonth() + offset, 1);
      monthKeys.push(getMonthKey(date));
    }
    state.transactions.forEach(transaction => {
      const month = String(transaction.date || '').slice(0, 7);
      if(/^\d{4}-\d{2}$/.test(month) && !monthKeys.includes(month)) monthKeys.push(month);
    });
    monthKeys.sort();

    const rows = [
      ['AssetGoal monthly spreadsheet'],
      ['Exported at', new Date().toISOString()],
      [],
      ['MONTHLY SUMMARY'],
      ['Month', 'Income', 'Recurring bills', 'Variable spending', 'Debt payments', 'One-time activity', 'Money left']
    ];
    const recurringTotal = state.expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
    const variableTotal = Object.values(state.variableExpenses)
      .reduce((sum, value) => sum + (Number(value) || 0), 0);
    monthKeys.forEach(month => {
      const activityNet = state.transactions
        .filter(transaction => String(transaction.date || '').slice(0, 7) === month)
        .reduce((sum, transaction) => sum + (transaction.type === 'income' ? 1 : -1) * (Number(transaction.amount) || 0), 0);
      rows.push([
        month,
        state.monthlyIncome,
        recurringTotal,
        variableTotal,
        Number(state.debt.monthlyPayments) || 0,
        activityNet,
        state.monthlyIncome - recurringTotal - variableTotal - (Number(state.debt.monthlyPayments) || 0) + activityNet
      ]);
    });

    rows.push([], ['RECURRING BILLS'], ['Bill', 'Monthly amount']);
    state.expenses.forEach(expense => rows.push([expense.name, Number(expense.amount) || 0]));
    rows.push([], ['VARIABLE SPENDING'], ['Category', 'Typical monthly amount']);
    Object.entries(state.variableExpenses).forEach(([name, value]) => {
      if(Number(value) > 0) rows.push([name, Number(value)]);
    });
    rows.push([], ['DEBT'], ['Item', 'Amount', 'Details']);
    rows.push(['Monthly payments', Number(state.debt.monthlyPayments) || 0, 'Minimum payments']);
    rows.push(['Total balance', Number(state.debt.totalBalance) || 0, 'Current balance']);
    rows.push(['Average interest rate', Number(state.debt.averageRate) || 0, 'Percent']);
    rows.push([], ['GOALS'], ['Goal', 'Target amount', 'Allocated from shared savings', 'Target date']);
    state.goals.forEach(goal => rows.push([
      goal.name,
      getGoalSavingsTarget(goal),
      getGoalStartingSaved(goal),
      goal.targetDate || ''
    ]));
    rows.push([], ['BALANCES'], ['Item', 'Amount']);
    rows.push(['Shared savings account', Number(state.balances.cashSavings) || 0]);
    rows.push(['Retirement savings', Number(state.balances.retirementSavings) || 0]);
    rows.push(['Emergency fund (included in shared savings)', getEmergencyFundStartingSaved()]);
    rows.push(['Emergency fund target months', getEmergencyFundMonths()]);
    rows.push([], ['ACTIVITY BY MONTH'], ['Month', 'Date', 'Type', 'Description', 'Amount']);
    state.transactions
      .slice()
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .forEach(transaction => rows.push([
        String(transaction.date || '').slice(0, 7),
        transaction.date,
        transaction.type,
        transaction.description,
        Number(transaction.amount) || 0
      ]));

    const csv = rows.map(row => row.map(value => {
      const text = String(value ?? '');
      return `"${text.replace(/"/g, '""')}"`;
    }).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `assetgoal-spreadsheet-${getMonthKey(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function applyColorScheme() {
    const schemeName = getProfileColorScheme();
    const scheme = colorSchemes[schemeName];
    Object.entries(scheme.colors).forEach(([property, value]) => {
      document.documentElement.style.setProperty(property, value);
    });
    document.body.dataset.colorScheme = schemeName;
    document.querySelector('meta[name="theme-color"]').content = scheme.colors['--theme-app-bg'];
  }

  function getThemeColor(property) {
    return getComputedStyle(document.documentElement).getPropertyValue(property).trim();
  }

  function renderColorSchemeControl() {
    const selectedScheme = getProfileColorScheme();
    const scheme = colorSchemes[selectedScheme];
    document.getElementById('profile-color-scheme').value = selectedScheme;
    document.getElementById('color-scheme-preview').style.background =
      `linear-gradient(145deg, ${scheme.colors['--theme-gradient-from']}, ${scheme.colors['--theme-gradient-to']})`;
    document.getElementById('color-scheme-preview').style.boxShadow =
      `inset 0 -7px 0 ${scheme.colors['--theme-accent']}`;
  }

  function setColorScheme(schemeName) {
    if(!Object.prototype.hasOwnProperty.call(colorSchemes, schemeName) || !state.profile) return;
    const previousScheme = getProfileColorScheme();
    state.profile.colorScheme = schemeName;
    applyColorScheme();
    try {
      saveData();
    } catch(storageError) {
      state.profile.colorScheme = previousScheme;
      applyColorScheme();
      console.error('Unable to save the color scheme preference.', storageError);
      const error = document.getElementById('color-scheme-error');
      error.textContent = 'We couldn’t save this color scheme in your browser. Check your browser storage settings and try again.';
      error.classList.remove('hidden');
      renderColorSchemeControl();
      return;
    }

    document.getElementById('color-scheme-error').classList.add('hidden');
    renderColorSchemeControl();
    if(homeChart) renderChart();
  }

  function saveProfileName(event) {
    event.preventDefault();
    const nameInput = document.getElementById('profile-name');
    const error = document.getElementById('profile-save-error');
    const name = nameInput.value.trim();
    if(!name) {
      nameInput.setCustomValidity('Enter your name.');
      nameInput.reportValidity();
      nameInput.setCustomValidity('');
      return;
    }
    if(!state.profile) {
      error.textContent = 'Your profile is not available. Reload the app and try again.';
      error.classList.remove('hidden');
      return;
    }

    const previousName = state.profile.name;
    state.profile.name = name;
    try {
      saveData();
    } catch(storageError) {
      state.profile.name = previousName;
      nameInput.value = previousName;
      console.error('Unable to save the profile name in browser storage.', storageError);
      error.textContent = 'We couldn’t save your name in this browser. Check your browser storage settings and try again.';
      error.classList.remove('hidden');
      return;
    }

    error.classList.add('hidden');
    document.getElementById('home-greeting').textContent = `Welcome, ${name}`;
    renderProfile();
  }

  function openDeleteAllDataDialog() {
    document.getElementById('delete-all-data-error').classList.add('hidden');
    document.getElementById('delete-all-data-dialog').showModal();
  }

  function closeDeleteAllDataDialog() {
    document.getElementById('delete-all-data-dialog').close();
  }

  async function confirmDeleteAllData() {
    const error = document.getElementById('delete-all-data-error');
    if(deletingAllData) return;
    if(accountSyncBusy) {
      error.textContent = 'Wait for account sync to finish, then try deleting your data again.';
      error.classList.remove('hidden');
      return;
    }
    deletingAllData = true;
    try {
      clearTimeout(accountSyncTimer);
      accountSyncTimer = null;
      queuedAccountSyncData = null;
      if(syncAccount && supabaseClient) {
        await accountSyncQueue.catch(syncError => {
          console.error('A pending cloud sync failed before deleting account data.', syncError);
        });
        const { error: cloudDeleteError } = await supabaseClient.rpc('delete_current_user');
        if(cloudDeleteError?.code === 'PGRST202') {
          deletingAllData = false;
          error.textContent = 'Supabase account deletion is not configured. No data was deleted. Ask the app administrator to install the delete_current_user function, then try again.';
          error.classList.remove('hidden');
          return;
        } else if(cloudDeleteError) {
          throw cloudDeleteError;
        }
        const { error: signOutError } = await supabaseClient.auth.signOut({ scope: 'local' });
        if(signOutError) throw signOutError;
      }
      for(let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if(key && key.startsWith('assetgoal_')) localStorage.removeItem(key);
      }
      for(let index = sessionStorage.length - 1; index >= 0; index--) {
        const key = sessionStorage.key(index);
        if(key && key.startsWith('assetgoal_')) sessionStorage.removeItem(key);
      }
    } catch(storageError) {
      deletingAllData = false;
      console.error('Unable to delete all AssetGoal data from the account or browser storage.', storageError);
      error.textContent = 'We couldn’t complete the deletion. Check your connection and storage settings, then try again.';
      error.classList.remove('hidden');
      return;
    }
    const preferences = window.Capacitor?.Plugins?.Preferences;
    if(preferences) {
      try {
        await nativeSaveQueue;
        if(!preferences.keys || !preferences.remove) {
          throw new Error('Native storage does not support listing and removing saved keys.');
        }
        const result = await preferences.keys();
        await Promise.all(result.keys
          .filter(key => key.startsWith('assetgoal_'))
          .map(key => preferences.remove({ key })));
      } catch(storageError) {
        deletingAllData = false;
        console.error('Unable to delete AssetGoal data from native storage.', storageError);
        error.textContent = 'Your account and browser data were deleted, but native app storage could not be cleared.';
        error.classList.remove('hidden');
        return;
      }
    }
    window.location.reload();
  }

  function updateProTestToggle() {
    const toggle = document.getElementById('pro-test-toggle');
    const headerButton = document.getElementById('header-pro-btn');
    const purchaseButton = document.getElementById('pro-buy-btn');
    toggle.textContent = state.isPro
      ? 'Switch to Free test mode'
      : 'Switch to Pro test mode';
    toggle.setAttribute('aria-pressed', String(state.isPro));
    toggle.setAttribute('aria-label', `Switch to ${state.isPro ? 'Free' : 'Pro'} test mode`);
    toggle.title = `Testing as ${state.isPro ? 'Pro' : 'Free'}; tap to switch`;
    headerButton.innerHTML = state.isPro
      ? '<svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg><span class="sm:hidden">Pro</span><span class="hidden sm:inline">Pro Active</span>'
      : '<svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m13 2-3 9h7l-6 11 2-9H6l7-11Z"/></svg><span class="sm:hidden">Pro</span><span class="hidden sm:inline">Unlock Pro ($9.99)</span>';
    headerButton.setAttribute('aria-label', state.isPro ? 'Pro is active' : 'Unlock Pro');
    purchaseButton.textContent = state.isPro ? 'Pro is active' : 'Unlock Lifetime Access — $9.99';
    purchaseButton.disabled = state.isPro;
    purchaseButton.classList.toggle('opacity-60', state.isPro);
    purchaseButton.classList.toggle('cursor-not-allowed', state.isPro);
  }

  function toggleProTestMode() {
    if(!developerToolsUnlocked || isSetupGuideActive()) return;
    state.isPro = !state.isPro;
    saveData();
    renderApp();
    updateProTestToggle();
  }

  function openDeveloperAccessDialog() {
    const error = document.getElementById('developer-password-error');
    error.classList.add('hidden');
    error.textContent = '';
    document.getElementById('developer-password').value = '';
    document.getElementById('developer-password-dialog').showModal();
    document.getElementById('developer-password').focus();
  }

  function closeDeveloperAccessDialog() {
    const dialog = document.getElementById('developer-password-dialog');
    if(dialog.open) dialog.close();
  }

  function unlockDeveloperTools(event) {
    event.preventDefault();
    const input = document.getElementById('developer-password');
    const error = document.getElementById('developer-password-error');
    if(input.value !== developerToolsPassword) {
      error.textContent = 'That password is not correct. Try again.';
      error.classList.remove('hidden');
      input.value = '';
      input.focus();
      return;
    }

    developerToolsUnlocked = true;
    document.getElementById('developer-tools-panel').classList.remove('hidden');
    document.getElementById('developer-tools-unlock').classList.add('hidden');
    document.getElementById('developer-access-status').textContent = 'Unlocked for this visit';
    closeDeveloperAccessDialog();
  }

  function lockDeveloperTools() {
    developerToolsUnlocked = false;
    document.getElementById('developer-tools-panel').classList.add('hidden');
    document.getElementById('developer-tools-unlock').classList.remove('hidden');
    document.getElementById('developer-access-status').textContent = 'Locked';
  }

  function isSetupGuideActive() {
    return !document.getElementById('setup-guide').classList.contains('hidden');
  }

  function isSetupInProgress() {
    return Boolean(state.profile && !state.profile.setupComplete && state.profile.setupStep);
  }

  function isSetupStepComplete(stepId = state.profile?.setupStep) {
    if(stepId === 'income' || stepId === 'frequency') return Number(state.monthlyIncome) > 0;
    if(stepId === 'bills' || stepId === 'goal-options') return true;
    if(stepId === 'goal-details') return state.goals.length > 0 || !document.getElementById('add-goal-btn').disabled;
    if(stepId === 'goal-add') return state.goals.length > 0;
    return false;
  }

  function updateSetupGuideActions() {
    if(!isSetupGuideActive() || !state.profile) return;
    const complete = isSetupStepComplete();
    const nextButton = document.getElementById('setup-guide-next');
    const backButton = document.getElementById('setup-guide-back');
    const skipButton = document.getElementById('setup-guide-skip');
    const stepIndex = setupGuideSteps.findIndex(step => step.id === state.profile.setupStep);
    nextButton.disabled = !complete;
    nextButton.classList.toggle('opacity-50', !complete);
    nextButton.classList.toggle('cursor-not-allowed', !complete);
    backButton.disabled = stepIndex <= 0;
    backButton.classList.toggle('opacity-50', stepIndex <= 0);
    backButton.classList.toggle('cursor-not-allowed', stepIndex <= 0);
    skipButton.disabled = false;
    skipButton.classList.remove('opacity-50', 'cursor-not-allowed');
    const hasMonthlyBills = state.expenses.some(expense => Number(expense.amount) > 0);
    let requirement = 'This step is complete. Continue when you’re ready.';
    if(state.profile.setupStep === 'bills' && !hasMonthlyBills) {
      requirement = 'Adding bills is optional. Continue whenever you’re ready.';
    } else if(state.profile.setupStep === 'goal-options') {
      requirement = 'These details are optional. Continue when you’re ready.';
    } else if(state.profile.setupStep === 'goal-add' && state.goals.length === 0) {
      requirement = 'Tap “Add to my plan” in the highlighted form to continue.';
    } else if(!complete && state.profile.setupStep === 'income') {
      requirement = 'Enter your take-home pay in the income section to continue.';
    } else if(!complete && state.profile.setupStep === 'frequency') {
      requirement = 'Enter your take-home pay above to continue.';
    } else if(!complete) {
      requirement = 'Enter a goal name and cost to continue.';
    }
    document.getElementById('setup-guide-requirement').textContent = requirement;
  }

  function clearSetupGuideFocus() {
    document.querySelectorAll('main.setup-focus').forEach(main => {
      main.classList.remove('setup-focus');
      Array.from(main.children).forEach(child => child.removeAttribute('inert'));
      main.querySelectorAll('.setup-focus-target').forEach(target => {
        target.classList.remove('setup-focus-target');
        target.removeAttribute('inert');
      });
    });
    document.querySelector('.mobile-container').classList.remove('setup-guide-active');
  }

  function isSetupGuideScrollAllowed(target) {
    const element = target instanceof Element ? target : target?.parentElement;
    return Boolean(element?.closest('#setup-guide, .setup-focus-target, #setup-skip-dialog'));
  }

  document.addEventListener('wheel', event => {
    if(isSetupGuideActive() && !isSetupGuideScrollAllowed(event.target)) event.preventDefault();
  }, { passive: false });

  document.addEventListener('touchmove', event => {
    if(isSetupGuideActive() && !isSetupGuideScrollAllowed(event.target)) event.preventDefault();
  }, { passive: false });

  document.addEventListener('keydown', event => {
    if(!isSetupGuideActive() || isSetupGuideScrollAllowed(event.target)) return;
    if(event.target instanceof Element && event.target.closest('button, input, select, textarea, summary, [contenteditable="true"]')) return;
    if(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
      event.preventDefault();
    }
  });

  function setSetupGuideNavigationLock(locked, activeTabId = null) {
    ['home', 'goals', 'oneoffs', 'cashflow', 'profile'].forEach(tabId => {
      const button = document.getElementById(`nav-${tabId}`);
      if(!button) return;
      const disabled = locked && tabId !== activeTabId;
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
      button.classList.toggle('opacity-40', disabled);
      button.classList.toggle('cursor-not-allowed', disabled);
    });

    ['header-pro-btn', 'pro-test-toggle', 'nav-add-expense'].forEach(id => {
      const button = document.getElementById(id);
      const disabled = locked;
      button.disabled = disabled;
      button.setAttribute('aria-disabled', String(disabled));
      button.classList.toggle('opacity-40', disabled);
      button.classList.toggle('cursor-not-allowed', disabled);
    });
  }

  function switchTab(tabId, swipeDirection = null, allowDuringSetup = false) {
    if(tabId === 'squad' && !developerToolsUnlocked) return;
    const setupGuideVisible = isSetupGuideActive();
    const currentTab = document.querySelector('main[id^="tab-"]:not(.hidden)');
    const setupInProgress = isSetupInProgress();
    const setupTabId = setupInProgress
      ? setupGuideSteps.find(step => step.id === state.profile?.setupStep)?.tab
      : null;
    if(setupInProgress && !allowDuringSetup &&
      currentTab?.id !== `tab-${tabId}` &&
      tabId !== 'pro' && tabId !== setupTabId) return;
    if(currentTab?.id === 'tab-profile' && tabId !== 'profile') lockDeveloperTools();

    if(tabId === 'pro' && currentTab && currentTab.id !== 'tab-pro') {
      document.getElementById('tab-pro').dataset.returnTabId = currentTab.id.replace('tab-', '');
    }

    ['home', 'cashflow', 'oneoffs', 'goals', 'squad', 'profile', 'pro'].forEach(t => {
      document.getElementById(`tab-${t}`).classList.add('hidden');
      const navBtn = document.getElementById(`nav-${t}`);
      if(navBtn) {
        navBtn.classList.remove('accent-brass');
        navBtn.classList.add('text-[#A38A7E]');
      }
    });
    const activeTab = document.getElementById(`tab-${tabId}`);
    activeTab.classList.remove('hidden');
    const setupGuide = document.getElementById('setup-guide');
    const proTab = document.getElementById('tab-pro');
    if(tabId === 'pro' && setupGuideVisible && setupInProgress) {
      setupGuide.classList.add('hidden');
      proTab.dataset.setupGuideSuspended = 'true';
      clearSetupGuideFocus();
    } else if(tabId === setupTabId && setupInProgress &&
      proTab.dataset.setupGuideSuspended === 'true') {
      delete proTab.dataset.setupGuideSuspended;
      startSetupGuide(state.profile.setupStep);
    }
    if(tabId === 'squad') renderSquad();
    const activeNav = document.getElementById(`nav-${tabId}`);
    if(activeNav) {
      activeNav.classList.remove('text-[#A38A7E]');
      activeNav.classList.add('accent-brass');
    }
    renderApp();
    window.scrollTo(0, 0);
    const animationClasses = [
      'tab-page-enter',
      'tab-swipe-in-from-right',
      'tab-swipe-in-from-left'
    ];
    activeTab.classList.remove(...animationClasses);
    void activeTab.offsetWidth;
    const animationClass = swipeDirection === 'left'
      ? 'tab-swipe-in-from-right'
      : swipeDirection === 'right'
        ? 'tab-swipe-in-from-left'
        : 'tab-page-enter';
    activeTab.classList.add(animationClass);
    setTimeout(() => activeTab.classList.remove(...animationClasses), 700);
  }

  function startQuickExpense() {
    if(isSetupInProgress()) return;
    const currentMonth = getMonthKey(new Date());
    if(selectedOneOffMonth !== currentMonth) changeTransactionMonth(currentMonth);
    switchTab('oneoffs');
    const addExtraDetails = document.getElementById('add-extra-details');
    addExtraDetails.open = true;
    document.getElementById('transaction-type').value = 'expense';
    setTransactionDateForMonth(currentMonth);
    updateFormActions();
    const amountInput = document.getElementById('transaction-amount');
    requestAnimationFrame(() => {
      amountInput.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center'
      });
      amountInput.focus({ preventScroll: true });
    });
  }

  function returnFromPro() {
    const proTab = document.getElementById('tab-pro');
    const setupTab = isSetupInProgress()
      ? setupGuideSteps.find(step => step.id === state.profile.setupStep)?.tab
      : null;
    const returnTab = setupTab || proTab.dataset.returnTabId || 'home';
    switchTab(returnTab, null, true);
    delete proTab.dataset.returnTabId;
  }

  function prepareOnboarding() {
    if(state.profile) document.getElementById('onboarding-name').value = state.profile.name;
  }

  function completeOnboarding(event) {
    event.preventDefault();
    const form = document.getElementById('onboarding-form');
    const error = document.getElementById('onboarding-error');
    if(!form.reportValidity()) return;

    const nameInput = document.getElementById('onboarding-name');
    if(!nameInput.value.trim()) {
      nameInput.setCustomValidity('Enter your name.');
      nameInput.reportValidity();
      nameInput.setCustomValidity('');
      return;
    }
    error.classList.add('hidden');

    state.profile = {
      ...state.profile,
      name: nameInput.value.trim(),
      email: state.profile?.email || '',
      createdAt: state.profile?.createdAt || new Date().toISOString(),
      colorScheme: getProfileColorScheme(),
      setupStep: 'income',
      setupComplete: false
    };

    try {
      saveData();
    } catch(storageError) {
      console.error('Unable to save the profile in browser storage.', storageError);
      error.textContent = 'We couldn’t save your profile in this browser. Check your browser storage settings and try again.';
      error.classList.remove('hidden');
      return;
    }
    form.classList.add('hidden');
    document.getElementById('onboarding-dialog').setAttribute('aria-labelledby', 'onboarding-account-title');
    document.getElementById('onboarding-account-step').classList.remove('hidden');
    document.getElementById('onboarding-account-email').focus();
  }

  function returnToOnboardingName() {
    document.getElementById('onboarding-account-step').classList.add('hidden');
    document.getElementById('onboarding-dialog').setAttribute('aria-labelledby', 'onboarding-title');
    document.getElementById('onboarding-account-form').classList.remove('hidden');
    const form = document.getElementById('onboarding-form');
    form.classList.remove('hidden');
    document.getElementById('onboarding-name').focus();
  }

  function finishOnboarding(skipSetupGuide = false) {
    document.getElementById('onboarding-dialog').close();
    document.getElementById('home-greeting').textContent = `Welcome, ${state.profile.name}`;
    if(skipSetupGuide) {
      state.profile.setupStep = null;
      state.profile.setupComplete = true;
      try {
        saveData();
      } catch(storageError) {
        console.error('Unable to save the completed account profile on this device.', storageError);
        setAccountSyncStatus('Signed in, but this device could not save your profile. Please check device storage.', true);
      }
      return;
    }
    startSetupGuide('income');
  }

  function startSetupGuide(stepId = state.profile?.setupStep) {
    if(!state.profile || state.profile.setupComplete) return;
    const restoredStepId = stepId === 'goal' ? 'goal-details' : stepId;
    const step = setupGuideSteps.find(item => item.id === restoredStepId) || setupGuideSteps[0];
    clearSetupGuideFocus();
    state.profile.setupStep = step.id;
    const stepIndex = setupGuideSteps.indexOf(step);
    document.getElementById('setup-guide-progress').textContent =
      `Step ${stepIndex + 1} of ${setupGuideSteps.length}`;
    const progressBar = document.getElementById('setup-guide-progressbar');
    progressBar.setAttribute('aria-valuemax', String(setupGuideSteps.length));
    progressBar.setAttribute('aria-valuenow', String(stepIndex + 1));
    document.getElementById('setup-guide-progress-fill').style.width =
      `${((stepIndex + 1) / setupGuideSteps.length) * 100}%`;
    document.getElementById('setup-guide-title').textContent = step.title;
    document.getElementById('setup-guide-copy').textContent = step.copy;
    const setupSummary = document.getElementById('setup-guide-summary');
    if(setupSummary) {
      const incomeStatus = Number(state.monthlyIncome) > 0 ? 'Income complete' : 'Income next';
      const billsStatus = state.expenses.some(expense => Number(expense.amount) > 0) ? 'Bills complete' : 'Bills optional';
      const goalStatus = state.goals.length > 0 ? 'Goal complete' : 'Goal next';
      setupSummary.textContent = `${incomeStatus} · ${billsStatus} · ${goalStatus}`;
    }
    const nextButton = document.getElementById('setup-guide-next');
    nextButton.textContent = step.id === 'goal-add' ? 'Finish setup' : 'Next';
    document.getElementById('setup-guide').classList.remove('hidden');

    if(document.querySelector(`main#tab-${step.tab}.hidden`)) switchTab(step.tab, null, true);
    const target = document.getElementById(step.targetId);
    const focusTarget = target.closest('.card-dark') || target;
    const activeMain = focusTarget.closest('main');
    focusTarget.classList.add('setup-focus-target');
    activeMain.classList.add('setup-focus');
    Array.from(activeMain.children).forEach(child => {
      if(child !== focusTarget) child.setAttribute('inert', '');
    });
    document.querySelector('.mobile-container').classList.add('setup-guide-active');
    const targetDetails = target.closest('details');
    if(targetDetails) targetDetails.open = true;
    setSetupGuideNavigationLock(true, step.tab);
    updateSetupGuideActions();
    window.setTimeout(() => focusTarget.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  function advanceSetupGuide() {
    if(!state.profile || state.profile.setupComplete || !isSetupStepComplete()) return;
    const stepIndex = setupGuideSteps.findIndex(step => step.id === state.profile.setupStep);
    if(stepIndex === setupGuideSteps.length - 1) {
      state.profile.setupStep = null;
      state.profile.setupComplete = true;
      saveData();
      document.getElementById('setup-guide').classList.add('hidden');
      clearSetupGuideFocus();
      setSetupGuideNavigationLock(false);
      switchTab('home', null, true);
      return;
    }

    state.profile.setupStep = setupGuideSteps[stepIndex + 1].id;
    saveData();
    startSetupGuide(state.profile.setupStep);
  }

  function goBackSetupGuide() {
    if(!state.profile || state.profile.setupComplete || !isSetupGuideActive()) return;
    const stepIndex = setupGuideSteps.findIndex(step => step.id === state.profile.setupStep);
    if(stepIndex <= 0) return;
    state.profile.setupStep = setupGuideSteps[stepIndex - 1].id;
    saveData();
    startSetupGuide(state.profile.setupStep);
  }

  function reopenSetupGuide() {
    if(!state.profile || isSetupGuideActive()) return;
    state.profile.setupComplete = false;
    state.profile.setupStep = state.profile.setupStep || 'income';
    saveData();
    startSetupGuide(state.profile.setupStep);
  }

  function skipSetupGuide() {
    if(!state.profile || state.profile.setupComplete || !isSetupGuideActive()) return;
    document.getElementById('setup-skip-dialog').showModal();
  }

  function cancelSetupGuideSkip() {
    document.getElementById('setup-skip-dialog').close();
  }

  function confirmSetupGuideSkip() {
    if(!state.profile || state.profile.setupComplete || !isSetupGuideActive()) return;
    document.getElementById('setup-skip-dialog').close();
    state.profile.setupStep = null;
    state.profile.setupComplete = true;
    saveData();
    document.getElementById('setup-guide').classList.add('hidden');
    clearSetupGuideFocus();
    setSetupGuideNavigationLock(false);
  }

  function setHorizon(years) {
    state.chartHorizonYears = years;
    saveData();
    renderApp();
  }

  function calculateIncome() {
    state.payPeriodsPerYear = parseFloat(document.getElementById('pay-frequency').value);
    let checkAmount = state.paycheckAmount;
    if(state.payPeriodsPerYear === 52 || state.payPeriodsPerYear === 26) {
      state.paycheckAmounts = [1, 2, 3, 4].map(index => {
        const value = document.getElementById(`recent-check-${index}`).value;
        return value === '' ? '' : Math.max(0, parseFloat(value) || 0);
      });
      const checks = state.paycheckAmounts.filter(amount => amount !== '');
      checkAmount = checks.length ? checks.reduce((total, amount) => total + amount, 0) / checks.length : 0;
      const hint = document.getElementById('paycheck-average-hint');
      hint.innerText = checks.length
        ? `Average of ${checks.length} ${checks.length === 1 ? 'paycheck' : 'paychecks'}: $${checkAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
        : 'Enter at least one paycheck to calculate your monthly estimate.';
    } else {
      state.paycheckAmount = Math.max(0, parseFloat(document.getElementById('check-amount').value) || 0);
      checkAmount = state.paycheckAmount;
    }

    state.monthlyIncome = Math.round(checkAmount * state.payPeriodsPerYear / 12 * 100) / 100;
    saveData();
    updateSummaryDisplays();
    renderOneOffs();
    updateSetupGuideActions();
  }

  function handlePayFrequencyChange() {
    const previousFrequency = state.payPeriodsPerYear;
    const newFrequency = parseFloat(document.getElementById('pay-frequency').value);
    if((previousFrequency === 26 || previousFrequency === 52) &&
      newFrequency !== 26 && newFrequency !== 52) {
      const checks = state.paycheckAmounts.filter(amount => amount !== '');
      if(checks.length) {
        state.paycheckAmount = checks.reduce((total, amount) => total + amount, 0) / checks.length;
      }
      document.getElementById('check-amount').value = state.paycheckAmount;
    }

    state.payPeriodsPerYear = newFrequency;
    const usesRecentChecks = newFrequency === 26 || newFrequency === 52;
    document.getElementById('single-paycheck-field').classList.toggle('hidden', usesRecentChecks);
    document.getElementById('recent-paychecks').classList.toggle('hidden', !usesRecentChecks);
    calculateIncome();
  }

  function availableOneOffMonths() {
    const currentMonth = getMonthKey(new Date());
    const createdAt = String(state.profile?.createdAt || '');
    const createdAtMonth = createdAt.match(/^\d{4}-(0[1-9]|1[0-2])/)?.[0];
    const parsedCreatedAt = createdAtMonth || (
      Number.isNaN(new Date(createdAt).getTime())
        ? null
        : getMonthKey(new Date(createdAt))
    );
    const savedMonths = [
      ...state.transactions.map(transaction => transaction.date.slice(0, 7)),
      ...Object.keys(state.monthlyBudgets)
    ];
    const accountStartMonth = parsedCreatedAt && parsedCreatedAt < currentMonth
      ? parsedCreatedAt
      : currentMonth;
    const freeHistoryStartMonth = shiftMonth(currentMonth, -2);
    const minimumMonth = state.isPro
      ? parsedCreatedAt
        ? accountStartMonth
        : savedMonths.reduce((oldest, savedMonth) =>
          savedMonth < oldest ? savedMonth : oldest, currentMonth)
      : accountStartMonth > freeHistoryStartMonth
        ? accountStartMonth
        : freeHistoryStartMonth;
    const months = [];
    for(let month = currentMonth; month >= minimumMonth; month = shiftMonth(month, -1)) {
      months.push(month);
    }
    return months;
  }

  function changeTransactionMonth(monthKey) {
    const months = availableOneOffMonths();
    selectedOneOffMonth = months.includes(monthKey) ? monthKey : months[0];
    setTransactionDateForMonth(selectedOneOffMonth);
    renderOneOffs();
    updateFormActions();
  }

  function setTransactionDateForMonth(monthKey) {
    const dateInput = document.getElementById('transaction-date');
    const currentMonth = getMonthKey(new Date());
    const [year, month] = monthKey.split('-').map(Number);
    const firstDay = `${monthKey}-01`;
    const lastDate = new Date(year, month, 0).getDate();
    const lastDay = monthKey === currentMonth
      ? getDateKey(new Date())
      : `${monthKey}-${String(lastDate).padStart(2, '0')}`;
    dateInput.min = firstDay;
    dateInput.max = lastDay;
    dateInput.value = monthKey === currentMonth ? lastDay : firstDay;
  }

  function renderOneOffs() {
    const monthSelect = document.getElementById('transaction-month');
    if(!monthSelect) return;
    const months = availableOneOffMonths();
    if(!months.includes(selectedOneOffMonth)) selectedOneOffMonth = months[0];
    monthSelect.innerHTML = months.map(month =>
      `<option value="${month}">${formatMonth(month)}${month === getMonthKey(new Date()) ? ' (current)' : ''}</option>`
    ).join('');
    monthSelect.value = selectedOneOffMonth;

    const historyNote = document.getElementById('transaction-history-note');
    const upgradeButton = document.getElementById('transaction-pro-upgrade');
    historyNote.innerText = 'Free includes up to 3 months of activity. Upgrade to Pro for your full account history.';
    historyNote.classList.toggle('hidden', state.isPro);
    upgradeButton.classList.toggle('hidden', state.isPro);

    const monthTransactions = state.transactions.filter(transaction =>
      transaction.date.slice(0, 7) === selectedOneOffMonth
    );
    const income = monthTransactions.reduce((total, transaction) =>
      total + (transaction.type === 'income' ? Number(transaction.amount) : 0), 0);
    const expenses = monthTransactions.reduce((total, transaction) =>
      total + (transaction.type === 'expense' ? Number(transaction.amount) : 0), 0);
    const net = income - expenses;
    const hasSavedBudget = Object.prototype.hasOwnProperty.call(state.monthlyBudgets, selectedOneOffMonth);
    const budget = ensureMonthlyBudget(selectedOneOffMonth);
    const recurringRemainder = budget.income - budget.fixedExpenses;
    const available = recurringRemainder + net;
    document.getElementById('oneoff-month-title').innerText = formatMonth(selectedOneOffMonth);
    document.getElementById('transaction-list-title').innerText = `${formatMonth(selectedOneOffMonth)} activity`;
    document.getElementById('oneoff-monthly-income').innerText = `$${budget.income.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    document.getElementById('oneoff-fixed-expenses').innerText = `−$${budget.fixedExpenses.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    const fixedExpenseItems = budget.expenseItems.length
      ? budget.expenseItems
      : budget.fixedExpenses > 0
        ? [{ name: 'Regular bills', amount: budget.fixedExpenses }]
        : [];
    document.getElementById('statement-fixed-list').innerHTML = fixedExpenseItems.length
      ? fixedExpenseItems.map(expense => `
        <div class="flex justify-between gap-3 text-xs">
          <span class="text-[#A38A7E] truncate">${escapeHtml(expense.name)}</span>
          <span class="text-[#D7C6B8]">−$${Number(expense.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
      `).join('')
      : '<p class="text-xs text-[#A38A7E]">No regular bills recorded.</p>';
    document.getElementById('oneoff-income-total').innerText = `$${income.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    document.getElementById('oneoff-expense-total').innerText = `$${expenses.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    const availableEl = document.getElementById('oneoff-available');
    const availableText = `${available < 0 ? '−' : ''}$${Math.abs(available).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    availableEl.innerText = availableText;
    availableEl.className = `text-2xl font-extrabold ${available < 0 ? 'text-red-400' : 'text-emerald-400'}`;
    document.getElementById('oneoff-budget-note').innerText = selectedOneOffMonth === getMonthKey(new Date())
      ? 'Regular income and bills use your Recurring settings.'
      : hasSavedBudget
        ? 'Income and bills show what was saved for this month.'
        : 'No saved totals for this month yet; current income and bills are shown.';
    document.getElementById('transaction-count').innerText =
      `${monthTransactions.length} ${monthTransactions.length === 1 ? 'item' : 'items'}`;

    const transactionList = document.getElementById('transaction-list');
    transactionList.innerHTML = monthTransactions.length
      ? [...monthTransactions].sort((a, b) => b.date.localeCompare(a.date)).map(transaction => `
        <div class="flex items-center gap-3 bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3">
          <span aria-hidden="true" class="w-9 h-9 rounded-full ${transaction.type === 'income' ? 'bg-emerald-950/50 text-emerald-400' : 'bg-red-950/40 text-red-400'} flex items-center justify-center font-bold">${transaction.type === 'income' ? '+' : '−'}</span>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-semibold text-[#FDFBF7] truncate">${escapeHtml(transaction.description || (transaction.type === 'income' ? 'Extra income' : 'Extra expense'))}</p>
            <p class="text-[11px] text-[#A38A7E]">${transaction.date}</p>
          </div>
          ${editingTransactionId === transaction.id ? `
            <div class="flex items-center gap-1">
              <span class="text-sm text-[#A38A7E]">$</span>
              <input id="edit-transaction-amount-${transaction.id}" type="number" min="0.01" step="0.01" value="${Number(transaction.amount)}" aria-label="Edit amount for ${escapeHtml(transaction.description || 'transaction')}" onkeydown="handleTransactionEditKey(event, ${transaction.id})" class="w-24 bg-[#241711] border border-brass rounded-lg p-2 text-right text-sm font-bold text-[#FDFBF7] focus:outline-none">
              <button onclick="saveOneOffAmount(${transaction.id})" aria-label="Save amount" class="px-2 py-1 rounded-lg bg-brass text-[#170F0B] text-xs font-bold">Save</button>
              <button onclick="cancelOneOffAmountEdit()" aria-label="Cancel amount edit" class="px-2 py-1 rounded-lg border border-[#3D2A20] text-[#A38A7E] text-xs">Cancel</button>
            </div>
          ` : `
            <button onclick="editOneOffAmount(${transaction.id})" aria-label="Edit amount ${transaction.type === 'income' ? 'plus' : 'minus'} $${Number(transaction.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}" title="Click to edit amount" class="text-sm font-bold ${transaction.type === 'income' ? 'text-emerald-400' : 'text-red-400'} hover:underline">${transaction.type === 'income' ? '+' : '−'}$${Number(transaction.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}</button>
          `}
          <button onclick="deleteOneOffTransaction(${transaction.id})" aria-label="Remove ${escapeHtml(transaction.description || 'transaction')}" class="w-8 h-8 rounded-full text-[#A38A7E] hover:text-red-400 text-lg">×</button>
        </div>
      `).join('')
      : `<p class="text-sm text-[#A38A7E] bg-[#170F0B] rounded-xl p-4">Nothing extra recorded for ${formatMonth(selectedOneOffMonth)} yet.</p>`;
    if(editingTransactionId !== null) {
      document.getElementById(`edit-transaction-amount-${editingTransactionId}`)?.focus();
    }
  }

  function editOneOffAmount(id) {
    if(!state.transactions.some(transaction => transaction.id === id)) return;
    editingTransactionId = id;
    renderOneOffs();
  }

  function cancelOneOffAmountEdit() {
    editingTransactionId = null;
    renderOneOffs();
  }

  function handleTransactionEditKey(event, id) {
    if(event.key === 'Enter') {
      event.preventDefault();
      saveOneOffAmount(id);
    } else if(event.key === 'Escape') {
      cancelOneOffAmountEdit();
    }
  }

  function saveOneOffAmount(id) {
    const transaction = state.transactions.find(item => item.id === id);
    const input = document.getElementById(`edit-transaction-amount-${id}`);
    const amount = input ? Number(input.value) : NaN;
    if(!transaction || !Number.isFinite(amount) || amount <= 0) {
      if(input) {
        input.setCustomValidity('Enter an amount greater than zero.');
        input.reportValidity();
      }
      return;
    }

    transaction.amount = amount;
    editingTransactionId = null;
    saveData();
    renderOneOffs();
    updateSummaryDisplays();
  }

  function updateFormActions() {
    const transactionAmount = Number(document.getElementById('transaction-amount')?.value);
    const transactionDate = document.getElementById('transaction-date')?.value || '';
    const transactionButton = document.getElementById('save-transaction-btn');
    if(transactionButton) {
      transactionButton.disabled = !Number.isFinite(transactionAmount) || transactionAmount <= 0 ||
        transactionDate.slice(0, 7) !== selectedOneOffMonth;
    }

    const expenseName = document.getElementById('new-exp-name')?.value.trim() || '';
    const expenseAmount = Number(document.getElementById('new-exp-val')?.value);
    const expenseButton = document.getElementById('add-expense-btn');
    const expenseLimitReached = !state.isPro && state.expenses.length >= freeExpenseLimit;
    if(expenseButton) {
      expenseButton.disabled = expenseLimitReached || !expenseName || !Number.isFinite(expenseAmount) || expenseAmount <= 0;
    }
    document.getElementById('expense-limit-note')?.classList.toggle('hidden', !expenseLimitReached);

    const goalName = document.getElementById('new-goal-name')?.value.trim() || '';
    const goalCost = Number((document.getElementById('new-goal-cost')?.value || '').replace(/,/g, ''));
    const goalButton = document.getElementById('add-goal-btn');
    if(goalButton) {
      goalButton.disabled = !goalName || !Number.isFinite(goalCost) || goalCost <= 0;
    }

  }

  function addOneOffTransaction() {
    const date = document.getElementById('transaction-date').value;
    const amount = parseFloat(document.getElementById('transaction-amount').value);
    const type = document.getElementById('transaction-type').value;
    const description = document.getElementById('transaction-description').value.trim();
    const error = document.getElementById('transaction-form-error');
    if(!date || date.slice(0, 7) !== selectedOneOffMonth) {
      error.innerText = 'Choose a date in the selected month.';
      error.classList.remove('hidden');
      return;
    }
    if(!Number.isFinite(amount) || amount <= 0) {
      error.innerText = 'Enter an amount greater than zero.';
      error.classList.remove('hidden');
      return;
    }

    let id = Date.now();
    while(state.transactions.some(transaction => Number(transaction.id) === id)) id++;
    state.transactions.push({
      id,
      date,
      type,
      amount,
      description: description || (type === 'income' ? 'Extra income' : 'Extra expense')
    });
    document.getElementById('transaction-amount').value = '';
    document.getElementById('transaction-description').value = '';
    error.classList.add('hidden');
    saveData();
    renderOneOffs();
    updateSummaryDisplays();
    updateFormActions();
    playAppSound('success');
  }

  function deleteOneOffTransaction(id) {
    state.transactions = state.transactions.filter(transaction => transaction.id !== id);
    if(editingTransactionId === id) editingTransactionId = null;
    saveData();
    renderOneOffs();
    updateSummaryDisplays();
  }

  function handleExpenseInput(id, val) {
    const exp = state.expenses.find(e => e.id === id);
    if(exp) {
      exp.amount = val === '' ? 0 : Math.max(0, parseFloat(val) || 0);
      saveData();
      updateSummaryDisplays();
      renderOneOffs();
      updateSetupGuideActions();
    }
  }

  function deleteExpense(id) {
    state.expenses = state.expenses.filter(e => e.id !== id);
    saveData();
    renderExpensesList();
    renderOneOffs();
    updateSummaryDisplays();
    updateSetupGuideActions();
  }

  function addCustomExpense() {
    if(!state.isPro && state.expenses.length >= freeExpenseLimit) {
      document.getElementById('expense-limit-note').classList.remove('hidden');
      return;
    }

    const nameInput = document.getElementById('new-exp-name');
    const valInput = document.getElementById('new-exp-val');
    const name = nameInput.value.trim();
    const amount = parseFloat(valInput.value);
    const error = document.getElementById('expense-form-error');
    if(!name || !Number.isFinite(amount) || amount <= 0) {
      error.innerText = !name ? 'Add a name for this bill.' : 'Enter a monthly amount greater than zero.';
      error.classList.remove('hidden');
      return;
    }

    state.expenses.push({
      id: 'exp_' + Date.now(),
      name,
      amount
    });

    nameInput.value = '';
    valInput.value = '';
    error.classList.add('hidden');
    saveData();
    renderApp();
    updateFormActions();
    playAppSound('success');
    updateSetupGuideActions();
  }

  function renderExpensesList() {
    const container = document.getElementById('expenses-sliders-container');
    document.getElementById('expense-count-badge').innerText = state.isPro
      ? `${state.expenses.length} ${state.expenses.length === 1 ? 'bill' : 'bills'}`
      : state.expenses.length > freeExpenseLimit
        ? `${state.expenses.length} bills`
        : `${state.expenses.length}/${freeExpenseLimit} bills`;
    container.innerHTML = state.expenses.length ? state.expenses.map(e => `
      <div class="expense-row flex flex-wrap items-center gap-3 bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3">
        <span aria-hidden="true" class="w-9 h-9 flex-shrink-0 rounded-full bg-brass/10 text-[#E2B887] flex items-center justify-center font-bold">${escapeHtml(e.name.trim().charAt(0).toUpperCase() || '$')}</span>
        <label for="expense-amount-${e.id}" class="expense-name min-w-0 flex-1 text-sm font-semibold leading-tight text-[#FDFBF7] whitespace-normal break-words">${escapeHtml(e.name)}</label>
        <div class="expense-controls ml-auto flex flex-shrink-0 items-center gap-1">
          <span aria-hidden="true" class="text-sm text-[#A38A7E]">$</span>
          <input id="expense-amount-${e.id}" type="number" min="0" step="0.01" value="${e.amount}" aria-label="${escapeHtml(e.name)} monthly amount" oninput="handleExpenseInput('${e.id}', this.value)" class="w-20 sm:w-24 bg-transparent text-right text-sm font-bold text-[#FDFBF7] focus:outline-none focus:ring-1 focus:ring-brass rounded p-1">
          <button onclick="deleteExpense('${e.id}')" aria-label="Remove ${escapeHtml(e.name)}" title="Remove bill" class="w-8 h-8 flex-shrink-0 rounded-full text-[#A38A7E] hover:text-red-400 hover:bg-red-950/40 text-lg">×</button>
        </div>
      </div>
    `).join('') : '<p class="text-sm text-[#A38A7E] bg-[#170F0B] rounded-xl p-4">No monthly bills yet. Add one below to get started.</p>';
    updateExpenseRowLayouts();
  }

  function updateExpenseRowLayouts() {
    document.querySelectorAll('.expense-row').forEach(row => {
      row.classList.remove('has-wrapped-name');
      const name = row.querySelector('.expense-name');
      const lineHeight = parseFloat(getComputedStyle(name).lineHeight);
      row.classList.toggle('has-wrapped-name', name.getBoundingClientRect().height > lineHeight + 1);
    });
  }

  window.addEventListener('resize', updateExpenseRowLayouts);

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function handleHysaChange(val, source) {
    const parsed = val === '' ? 0 : parseFloat(val);
    state.hysaRate = Number.isFinite(parsed) ? parsed : 0;
    const numberInput = document.getElementById('num-hysa');
    const sliderInput = document.getElementById('slider-hysa');
    if(source === sliderInput) numberInput.value = val;
    else sliderInput.value = state.hysaRate;
    saveData();
    document.getElementById('chart-apy-badge').innerText = 'Interest estimate';
    state.goals.forEach(goal => recalculateGoalCard(goal.id));
    updateSummaryDisplays();
  }

  function handleVariableExpenseInput(field, rawVal) {
    state.variableExpenses[field] = Math.max(0, Number(rawVal) || 0);
    saveData();
    updateSummaryDisplays();
  }

  function handleDebtInput(field, rawVal) {
    state.debt[field] = Math.max(0, Number(rawVal) || 0);
    saveData();
    updateDebtPayoffEstimate();
    updateSummaryDisplays();
  }

  function updateDebtPayoffEstimate() {
    const element = document.getElementById('debt-payoff-estimate');
    if(!element) return;
    const balance = Number(state.debt.totalBalance) || 0;
    const payment = Number(state.debt.monthlyPayments) || 0;
    const monthlyRate = (Number(state.debt.averageRate) || 0) / 1200;
    if(balance <= 0) {
      element.textContent = 'Add a balance to estimate payoff time.';
      return;
    }
    if(payment <= 0 || (monthlyRate > 0 && payment <= balance * monthlyRate)) {
      element.textContent = 'Add a payment greater than the monthly interest to estimate payoff time.';
      return;
    }
    const months = monthlyRate > 0
      ? Math.ceil(-Math.log(1 - balance * monthlyRate / payment) / Math.log(1 + monthlyRate))
      : Math.ceil(balance / payment);
    element.textContent = `Estimated payoff: about ${months} month${months === 1 ? '' : 's'} at the current payment.`;
  }

  function handleBalanceInput(field, rawVal) {
    state.balances[field] = Math.max(0, Number(rawVal) || 0);
    saveData();
    renderChart();
  }

  function handleGoalInput(goalId, field, rawVal, input = null) {
    const goal = state.goals.find(g => g.id === goalId);
    if(!goal) return;

    if(field === 'targetDate') {
      goal[field] = String(rawVal || '');
    } else if(rawVal === '') {
      goal[field] = '';
    } else {
      const num = parseFloat(String(rawVal).replace(/,/g, ''));
      goal[field] = isNaN(num) ? '' : num;
    }

    if(field === 'downPercent' && goal[field] !== '') {
      goal[field] = Math.min(100, Math.max(0, goal[field]));
      if(input) input.value = String(goal[field]);
    }

    if(field === 'allocPercent') {
      const available = Math.max(0, 100 - getTotalAllocationPercent(goalId, false, true));
      goal.allocPercent = Math.min(available, Math.max(0, Number(goal[field]) || 0));
      const slider = document.getElementById(`goal-allocation-${goalId}`);
      if(slider) slider.value = String(goal.allocPercent);
    } else if(field === 'allocAmount') {
      const availablePercent = Math.max(0, 100 - getTotalAllocationPercent(goalId, false, true));
      const availableAmount = getMonthlySavingsRoom() * availablePercent / 100;
      goal.allocAmount = Math.round(Math.min(availableAmount, Math.max(0, Number(goal[field]) || 0)) * 100) / 100;
      if(getMonthlySavingsRoom() > 0) {
        goal.allocPercent = goal.allocAmount / getMonthlySavingsRoom() * 100;
      }
      if(input) input.value = String(goal.allocAmount);
    }
    saveData();
    updateSummaryDisplays();
  }

  function formatGoalAmount(input) {
    const raw = input.value.replace(/,/g, '').trim();
    if(raw === '') return;
    const amount = Number(raw);
    if(Number.isFinite(amount)) input.value = amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  function formatGoalAmountValue(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '';
  }

  function recalculateGoalCard(goalId) {
    const goal = state.goals.find(g => g.id === goalId);
    if(!goal) return;

    const timeEl = document.getElementById(`time-${goalId}`);
    const finEl = document.getElementById(`fin-${goalId}`);
    const loanEl = document.getElementById(`loan-${goalId}`);
    const allocValEl = document.getElementById(`val-${goalId}-allocPercent`);
    const deadlineEl = document.getElementById(`deadline-${goalId}`);
    const homeTimeEl = document.getElementById(`home-time-${goalId}`);

    const totalCost = parseFloat(goal.totalCost) || 0;
    const startingSaved = getGoalStartingSaved(goal);
    const allocPercent = getGoalAllocationPercent(goal);
    const interestRate = parseFloat(goal.interestRate) || 0;
    const loanTermMonths = parseFloat(goal.loanTermMonths) || 0;

    const targetDown = getGoalSavingsTarget(goal);
    const remaining = Math.max(0, targetDown - startingSaved);
    const monthlyAlloc = getCurrentPeriodInvestmentRoom() * (allocPercent / 100);
    if(allocValEl) {
      const allocationValue = getAllocationMode() === 'dollar'
        ? `$${formatGoalAmountValue(getStoredGoalAllocationAmount(goal))}/mo`
        : `${getStoredGoalAllocationPercent(goal)}%`;
      allocValEl.innerText = isEmergencyFundPriorityActiveForCurrentPeriod()
        ? `${allocationValue} · Paused`
        : allocationValue;
    }

    const monthsToGoal = getGoalTimelineMonths(goal);
    if(homeTimeEl) homeTimeEl.innerText = formatGoalTimeline(monthsToGoal);
    const contributionEl = document.getElementById(`contribution-${goalId}`);
    if(contributionEl) contributionEl.innerText = `$${Math.round(monthlyAlloc).toLocaleString()}/mo`;
    const homeContributionEl = document.getElementById(`home-monthly-contribution-${goalId}`);
    if(homeContributionEl) homeContributionEl.innerText = `$${Math.round(monthlyAlloc).toLocaleString()}/mo`;
    if(timeEl) timeEl.innerText = formatGoalTimeline(monthsToGoal);
    const progressLabelEl = document.getElementById(`progress-label-${goalId}`);
    const progressBarEl = document.getElementById(`progress-bar-${goalId}`);
    const progress = targetDown > 0 ? Math.min(100, Math.max(0, startingSaved / targetDown * 100)) : 0;
    if(progressLabelEl) progressLabelEl.innerText = `${formatGoalAmountValue(startingSaved)} of ${formatGoalAmountValue(targetDown)}`;
    if(progressBarEl) progressBarEl.style.width = `${progress}%`;
    if(deadlineEl) {
      const deadlineStatus = getGoalDeadlineStatus(goal, monthsToGoal);
      deadlineEl.innerText = deadlineStatus;
      deadlineEl.classList.toggle('text-emerald-400', deadlineStatus.startsWith('On track'));
      deadlineEl.classList.toggle('text-red-400', deadlineStatus.startsWith('Behind'));
    }

    const loanPrincipal = Math.max(0, totalCost - totalCost * getGoalDownPercent(goal) / 100);
    const estLoan = calculateMonthlyLoanPayment(loanPrincipal, interestRate, loanTermMonths);

    if(finEl) finEl.innerText = `$${Math.round(loanPrincipal).toLocaleString()} financed`;
    if(loanEl) loanEl.innerText = `$${estLoan}/mo`;
  }

  function handleRetirementInput(field, rawVal) {
    if(rawVal === '') {
      state.retirement[field] = '';
    } else {
      const num = parseFloat(rawVal);
      state.retirement[field] = isNaN(num) ? '' : num;
    }
    if(field === 'allocPercent') {
      const available = Math.max(0, 100 - getTotalAllocationPercent(null, true, true));
      state.retirement.allocPercent = Math.min(available, Math.max(0, Number(state.retirement.allocPercent) || 0));
      document.getElementById('ret-alloc-slider').value = String(state.retirement.allocPercent);
    } else if(field === 'allocAmount') {
      const availablePercent = Math.max(0, 100 - getTotalAllocationPercent(null, true, true));
      const availableAmount = getMonthlySavingsRoom() * availablePercent / 100;
      state.retirement.allocAmount =
        Math.round(Math.min(availableAmount, Math.max(0, Number(state.retirement.allocAmount) || 0)) * 100) / 100;
      if(getMonthlySavingsRoom() > 0) {
        state.retirement.allocPercent = state.retirement.allocAmount / getMonthlySavingsRoom() * 100;
      }
      document.getElementById('ret-alloc-slider').value = String(state.retirement.allocAmount);
    }
    saveData();
    updateSummaryDisplays();
  }

  function handleEmergencyFundInput(field, rawVal) {
    const parsedValue = Number(rawVal);
    const value = Number.isFinite(parsedValue) ? parsedValue : 0;
    if(field === 'targetMonths') {
      if(rawVal === 'none') {
        state.emergencyFund.enabled = false;
      } else if(rawVal === 'custom') {
        state.emergencyFund.enabled = true;
        state.emergencyFund.useCustomTargetMonths = true;
      } else {
        state.emergencyFund.enabled = true;
        state.emergencyFund.targetMonths = Math.min(6, Math.max(3, value || 3));
        state.emergencyFund.useCustomTargetMonths = false;
      }
    } else if(field === 'customTargetMonths') {
      state.emergencyFund.enabled = true;
      state.emergencyFund.useCustomTargetMonths = true;
      if(String(rawVal).trim() !== '' && value >= 0) {
        state.emergencyFund.customTargetMonths = Math.floor(value);
      }
    } else if(field === 'allocPercent') {
      const available = Math.max(0, 100 - getTotalAllocationPercent(null, false, true));
      state.emergencyFund.allocPercent = Math.min(available, Math.max(0, value));
    }
    saveData();
    updateSummaryDisplays();
  }

  function handleSavingsAccountInput(rawVal) {
    const parsedValue = Number(rawVal);
    state.balances.cashSavings = Math.max(0, Number.isFinite(parsedValue) ? parsedValue : 0);
    saveData();
    updateSummaryDisplays();
  }

  function updateSavingsAccountDisplay() {
    const input = document.getElementById('savings-account-balance');
    if(input && document.activeElement !== input) {
      input.value = String(state.balances.cashSavings ?? 0);
    }
  }

  function updateEmergencyFundDisplay() {
    const targetMonthsInput = document.getElementById('emergency-fund-target-months');
    const customMonthsField = document.getElementById('emergency-fund-custom-months-field');
    const customMonthsInput = document.getElementById('emergency-fund-custom-months');
    if(!targetMonthsInput || !customMonthsField || !customMonthsInput) return;

    const targetMonths = getEmergencyFundMonths();
    const target = getEmergencyFundTarget();
    const saved = getEmergencyFundStartingSaved();
    const remaining = Math.max(0, target - saved);
    const allocationPercent = getEmergencyFundAllocationPercent();
    const monthlyAllocation = getCurrentPeriodEmergencyFundContribution();
    const recurringAllocation = getMonthlySavingsRoom() * (allocationPercent / 100);
    const monthsToTarget = estimateMonthsToGoal(remaining, recurringAllocation, (state.hysaRate / 100) / 12);
    const progress = target > 0 ? Math.min(100, saved / target * 100) : 0;
    const complete = target > 0 && saved >= target;

    if(document.activeElement !== targetMonthsInput) {
      targetMonthsInput.value = !state.emergencyFund.enabled
        ? 'none'
        : state.emergencyFund.useCustomTargetMonths
          ? 'custom'
          : String(targetMonths);
    }
    customMonthsField.classList.toggle('hidden',
      !state.emergencyFund.enabled || !state.emergencyFund.useCustomTargetMonths);
    if(document.activeElement !== customMonthsInput) {
      customMonthsInput.value = String(state.emergencyFund.customTargetMonths);
    }
    document.getElementById('emergency-fund-target-summary').innerText = !state.emergencyFund.enabled
      ? 'Emergency fund turned off'
      : `${targetMonths} months of expenses · $${Math.round(target).toLocaleString()} target`;
    document.getElementById('emergency-fund-target').innerText =
      `$${target.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    document.getElementById('emergency-fund-progress-label').innerText = !state.emergencyFund.enabled
      ? `$${saved.toLocaleString(undefined, { maximumFractionDigits: 2 })} saved · contributions off`
      : `$${saved.toLocaleString(undefined, { maximumFractionDigits: 2 })} saved of $${target.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    document.getElementById('emergency-fund-progress').style.width = `${progress}%`;
    document.getElementById('emergency-fund-progressbar').setAttribute('aria-valuenow', progress.toFixed(1));
    document.getElementById('emergency-fund-time').innerText = !state.emergencyFund.enabled
      ? 'Emergency fund contributions are turned off.'
      : targetMonths === 0
        ? 'Set a target to start emergency fund contributions.'
        : target <= 0
          ? 'Add monthly expenses to calculate your target.'
      : complete
        ? 'Emergency fund target reached.'
        : `Estimated time: ${formatGoalTimeline(monthsToTarget)}`;
    document.getElementById('emergency-fund-monthly-badge').innerText =
      `$${Math.round(monthlyAllocation).toLocaleString()}/mo`;
    document.getElementById('emergency-fund-alloc-value').innerText = !state.emergencyFund.enabled
      ? 'Emergency fund is off'
      : complete
        ? 'Target met — other plans resume'
        : targetMonths === 0
          ? 'No emergency fund target'
          : target > 0
          ? '100% until target is met'
          : 'Set up monthly expenses first';

    const homeTarget = document.getElementById('home-emergency-fund-target');
    const homeContribution = document.getElementById('home-emergency-fund-contribution');
    const homeTime = document.getElementById('home-time-emergency-fund');
    const homeProgress = document.getElementById('home-emergency-fund-progress');
    if(homeTarget) homeTarget.innerText = !state.emergencyFund.enabled
      ? 'Emergency fund off'
      : `$${Math.round(target).toLocaleString()} target`;
    if(homeContribution) homeContribution.innerText = `$${Math.round(monthlyAllocation).toLocaleString()}`;
    if(homeTime) homeTime.innerText = !state.emergencyFund.enabled
      ? 'Contributions turned off'
      : targetMonths === 0
        ? 'No emergency fund target'
        : target <= 0
          ? 'Add monthly expenses to set a target'
          : complete
            ? 'Target reached'
            : formatGoalTimeline(monthsToTarget);
    if(homeProgress) homeProgress.innerText = `${progress.toFixed(0)}% funded`;
  }

  function recalculateRetirementModule() {
    const ret = state.retirement;
    const badge = document.getElementById('ret-alloc-badge');
    const rateVal = document.getElementById('ret-rate-val');
    const allocVal = document.getElementById('ret-alloc-val');
    const nestEggEl = document.getElementById('ret-nest-egg-val');

    const retMonthlyPmt = getCurrentPeriodInvestmentRoom() * (getRetirementAllocationPercent() / 100);
    const storedRetirementPercent = getStoredRetirementAllocationPercent();
    if(badge) badge.innerText = `$${Math.round(retMonthlyPmt).toLocaleString()} this month`;
    const homeRetMonthly = document.getElementById('home-retirement-contribution');
    if(homeRetMonthly) homeRetMonthly.innerText = `$${Math.round(retMonthlyPmt).toLocaleString()}`;
    if(rateVal) rateVal.innerText = `${ret.returnRate || 0}% APY`;
    if(allocVal) {
      const allocationValue = getAllocationMode() === 'dollar'
        ? `$${formatGoalAmountValue(getStoredRetirementAllocationAmount())}/mo`
        : `${storedRetirementPercent}%`;
      allocVal.innerText = isEmergencyFundPriorityActiveForCurrentPeriod()
        ? `${allocationValue} · Paused`
        : allocationValue;
      allocVal.classList.toggle('text-red-300', isEmergencyFundPriorityActiveForCurrentPeriod());
      allocVal.classList.toggle('text-emerald-400', !isEmergencyFundPriorityActiveForCurrentPeriod());
      allocVal.classList.toggle('uppercase', isEmergencyFundPriorityActiveForCurrentPeriod());
    }

    const currAge = parseFloat(ret.currAge) || 20;
    const targetAge = parseFloat(ret.targetAge) || 60;
    const returnRate = parseFloat(ret.returnRate) || 0;
    const retYears = Math.max(1, targetAge - currAge);
    const retMonths = retYears * 12;
    const retR = (returnRate / 100) / 12;
    const startingBalance = Math.max(0, Number(ret.startingBalance) || 0);
    const matchRate = Math.max(0, Math.min(100, Number(ret.employerMatchPercent) || 0)) / 100;
    const matchedMonthlyPmt = retMonthlyPmt * (1 + matchRate);
    const nestEgg = retR > 0
      ? Math.round(startingBalance * Math.pow(1 + retR, retMonths) + matchedMonthlyPmt * ((Math.pow(1 + retR, retMonths) - 1) / retR))
      : Math.round(startingBalance + matchedMonthlyPmt * retMonths);

    if(nestEggEl) nestEggEl.innerText = `$${nestEgg.toLocaleString()}`;
  }

  function deleteGoal(goalId) {
    state.goals = state.goals.filter(g => g.id !== goalId);
    saveData();
    renderApp();
    updateSetupGuideActions();
  }

  function requestGoalDeletion(goalId) {
    const goal = state.goals.find(item => String(item.id) === String(goalId));
    if(!goal) return;

    const dialog = document.getElementById('goal-delete-dialog');
    dialog.dataset.goalId = String(goal.id);
    document.getElementById('goal-delete-name').textContent = goal.name;
    dialog.showModal();
  }

  function cancelGoalDeletion() {
    document.getElementById('goal-delete-dialog').close();
  }

  function confirmGoalDeletion() {
    const dialog = document.getElementById('goal-delete-dialog');
    const goal = state.goals.find(item => String(item.id) === dialog.dataset.goalId);
    if(!goal) {
      dialog.close();
      return;
    }

    dialog.close();
    deleteGoal(goal.id);
  }

  function addCustomGoal() {
    if(!state.isPro && state.goals.length >= 2) {
      switchTab('pro');
      return;
    }

    const name = document.getElementById('new-goal-name').value.trim() || 'Custom Asset';
    const cost = parseFloat(document.getElementById('new-goal-cost').value.replace(/,/g, '')) || 15000;
    const type = document.getElementById('new-goal-type').value;
    const targetDate = document.getElementById('new-goal-date').value;
    const monthlyOwnershipCost = Math.max(0, Number(document.getElementById('new-goal-monthly-cost')?.value) || 0);
    const extraCost = Math.max(0, Number(document.getElementById('new-goal-extra-cost').value) || 0);
    const typeSettings = goalTypeSettings[type];
    if(!typeSettings) {
      console.error(`Unsupported savings goal type: ${type}`);
      return;
    }

    state.goals.push({
      id: Date.now(),
      name,
      type,
      totalCost: cost,
      targetDate,
      monthlyOwnershipCost,
      extraCost,
      downPercent: typeSettings.downPercent,
      loanTermMonths: typeSettings.loanTermMonths,
      interestRate: typeSettings.interestRate,
      allocPercent: Math.min(10, Math.max(0, 100 - getTotalAllocationPercent(null, false, true)))
    });

    document.getElementById('new-goal-name').value = '';
    document.getElementById('new-goal-cost').value = '';
    document.getElementById('new-goal-date').value = '';
    if(document.getElementById('new-goal-monthly-cost')) document.getElementById('new-goal-monthly-cost').value = '';
    document.getElementById('new-goal-extra-cost').value = '';
    saveData();
    renderApp();
    updateFormActions();
    updateSetupGuideActions();
    if(state.profile?.setupStep === 'goal') startSetupGuide('goal');
    playAppSound('success');
  }

  function calculateMonthlyLoanPayment(principal, annualRate, termMonths) {
    if(principal <= 0 || termMonths <= 0) return 0;
    const r = (annualRate / 100) / 12;
    if(r === 0) return Math.round(principal / termMonths);
    return Math.round(principal * (r * Math.pow(1 + r, termMonths)) / (Math.pow(1 + r, termMonths) - 1));
  }

  function getGoalDeadlineStatus(goal, monthsToGoal) {
    if(!goal.targetDate) return '';
    const deadline = new Date(`${goal.targetDate}T00:00:00`);
    if(Number.isNaN(deadline.getTime())) return '';
    const monthsAvailable = Math.max(0,
      (deadline.getFullYear() - new Date().getFullYear()) * 12 +
      deadline.getMonth() - new Date().getMonth());
    return Number.isFinite(monthsToGoal) && monthsToGoal <= monthsAvailable
      ? `On track for ${deadline.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
      : `Behind target date: ${deadline.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`;
  }

  function unlockProTier() {
    state.isPro = true;
    saveData();
    switchTab('home');
    updateProTestToggle();
    playAppSound('success');
  }

  function updateSummaryDisplays() {
    const selectedBudget = getSelectedMonthBudget();
    const selectedCashflow = getSelectedMonthCashflow();
    const selectedMonth = getSelectedMonthKey();
    const currentMonth = getMonthKey(new Date());
    const selectedExpenses = selectedBudget.fixedExpenses;
    document.getElementById('home-monthly-income').innerText = `$${selectedBudget.income.toLocaleString()}`;
    document.getElementById('calc-monthly-income').innerText = `$${state.monthlyIncome.toLocaleString()}`;
    document.getElementById('calc-summary-monthly-income').innerText = `$${state.monthlyIncome.toLocaleString()}`;
    document.getElementById('home-monthly-expenses').innerText = `$${selectedExpenses.toLocaleString()}`;
    document.getElementById('calc-total-expenses').innerText = `$${state.totalExpenses.toLocaleString()}`;
    const currentCashflow = selectedCashflow;
    const plannedSavings = getEmergencyFundAllocationPercent() > 0
      ? getCurrentPeriodEmergencyFundContribution() +
        state.goals.reduce((total, goal) =>
          total + getCurrentPeriodOtherAllocationAmount(getStoredGoalAllocationPercent(goal)), 0) +
        getCurrentPeriodOtherAllocationAmount(getStoredRetirementAllocationPercent())
      : getCurrentPeriodInvestmentRoom() * Math.min(100, getTotalAllocationPercent()) / 100;
    const safeToSpendEl = document.getElementById('home-safe-to-spend');
    if(safeToSpendEl) {
      const safeToSpend = Math.max(0, currentCashflow - plannedSavings);
      safeToSpendEl.innerText = `$${safeToSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
      safeToSpendEl.className = `font-bold ${currentCashflow < 0 ? 'text-red-300' : 'text-emerald-300'}`;
    }
    const currentCashflowEl = document.getElementById('home-net-cashflow');
    currentCashflowEl.innerText = `${currentCashflow < 0 ? '−' : ''}$${Math.abs(currentCashflow).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    currentCashflowEl.className = `text-3xl font-black mt-0.5 ${currentCashflow < 0 ? 'text-red-400' : 'text-[#E2B887]'}`;
    const homeMonthLabel = document.getElementById('home-month-label');
    if(homeMonthLabel) homeMonthLabel.innerText = `Money left in ${formatMonth(selectedMonth)}`;
    const planAvailableLabel = document.getElementById('plan-available-label');
    if(planAvailableLabel) planAvailableLabel.innerText = `Available in ${formatMonth(selectedMonth)}`;
    const planAvailable = document.getElementById('plan-monthly-available');
    if(planAvailable) planAvailable.innerText = `$${Math.max(0, selectedCashflow).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    const recurringRemainderEl = document.getElementById('calc-net-remainder');
    recurringRemainderEl.innerText = `${state.netCashflow < 0 ? '−' : ''}$${Math.abs(state.netCashflow).toLocaleString()}`;
    recurringRemainderEl.className = `text-3xl font-extrabold mt-1 ${state.netCashflow < 0 ? 'text-red-400' : 'text-emerald-400'}`;
    const oneOffNet = getCurrentMonthOneOffNet();
    const oneOffTotal = document.getElementById('home-oneoff-total');
    oneOffTotal.innerHTML = `${oneOffNet > 0 ? '+' : oneOffNet < 0 ? '−' : ''}$${Math.abs(oneOffNet).toLocaleString(undefined, { maximumFractionDigits: 2 })} <span>›</span>`;
    oneOffTotal.className = `font-bold ${oneOffNet > 0 ? 'text-emerald-400' : oneOffNet < 0 ? 'text-red-400' : 'text-[#FDFBF7]'}`;

    const months = state.chartHorizonYears * 12;
    const r = (state.hysaRate / 100) / 12;
    const totalAllocPct = getTotalAllocationPercent();
    const allocationRate = Math.min(100, totalAllocPct) / 100;
    const recurringSavings = getMonthlySavingsRoom() * allocationRate;
    const currentMonthSavings = getCurrentPeriodInvestmentRoom() * allocationRate;
    let projectedBalance = 0;
    let totalContributed = 0;
    for(let month = 1; month <= months; month++) {
      const contribution = month === 1 ? currentMonthSavings : recurringSavings;
      projectedBalance = projectedBalance * (1 + r) + contribution;
      totalContributed += contribution;
    }
    const interestEarned = Math.max(0, Math.round(projectedBalance - totalContributed));

    document.getElementById('home-interest-label').innerText =
      `Estimated interest growth (${state.chartHorizonYears} ${state.chartHorizonYears === 1 ? 'year' : 'years'}):`;
    document.getElementById('home-interest-earned').innerText = `+$${interestEarned.toLocaleString()}`;
    document.getElementById('chart-investment-note').innerText = currentCashflow < 0
      ? 'You’re spending more than your income this month, so there’s no money left to put toward savings.'
      : `$${getCurrentPeriodInvestmentRoom().toLocaleString(undefined, { maximumFractionDigits: 2 })} is available for savings after this month’s bills and extra income or spending. Completed goals send extra money to the next active goal, then to the HYSA. Emergency-fund money stays invested after its target is met.`;
    const warning = document.getElementById('planning-warning');
    const warnings = [];
    const ownershipCosts = state.goals.reduce((sum, goal) => sum + (Number(goal.monthlyOwnershipCost) || 0), 0);
    if(state.netCashflow < 0) {
      warnings.push(`Your recurring plan is short by $${Math.abs(state.netCashflow).toLocaleString(undefined, { maximumFractionDigits: 2 })} each month. Lower a bill or add income before setting savings goals.`);
    }
    if(state.currentMonthCashflow < 0) {
      warnings.push(`This month is over budget by $${Math.abs(state.currentMonthCashflow).toLocaleString(undefined, { maximumFractionDigits: 2 })} after one-time activity.`);
    }
    if(state.debt.totalBalance > 0 && state.debt.monthlyPayments <= 0) warnings.push('Add debt minimum payments to avoid overstating available savings.');
    if(ownershipCosts > state.currentMonthCashflow && ownershipCosts > 0) warnings.push('Planned ownership costs exceed this month’s available cash flow.');
    if(getTotalAllocationPercent() > 100) warnings.push('Your savings allocations exceed 100% of available money.');
    warning.textContent = warnings.join(' ');
    warning.classList.toggle('hidden', warnings.length === 0);
    renderSpendingBreakdown();
    renderRecommendation();
    recalculateRetirementModule();
    updateAllocationControls();
    renderChart();
    state.goals.forEach(goal => recalculateGoalCard(goal.id));
  }

  function renderSpendingBreakdown() {
    const container = document.getElementById('spending-breakdown');
    if(!container) return;
    const categories = [
      { name: 'Regular bills', amount: state.expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) },
      { name: 'Fuel and travel', amount: Number(state.variableExpenses.fuel) || 0 },
      { name: 'Dining', amount: Number(state.variableExpenses.dining) || 0 },
      { name: 'Subscriptions', amount: Number(state.variableExpenses.subscriptions) || 0 },
      { name: 'Medical', amount: Number(state.variableExpenses.medical) || 0 },
      { name: 'Debt payments', amount: Number(state.debt.monthlyPayments) || 0 },
      { name: 'Other', amount: (Number(state.variableExpenses.other) || 0) }
    ].filter(item => item.amount > 0);
    const total = categories.reduce((sum, item) => sum + item.amount, 0);
    container.innerHTML = categories.length
      ? categories.map(item => {
        const percent = total > 0 ? item.amount / total * 100 : 0;
        return `<div>
          <div class="flex justify-between gap-3 text-xs"><span class="text-[#A38A7E]">${item.name}</span><span class="font-semibold text-[#FDFBF7]">$${item.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span></div>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-[#170F0B]"><div class="h-full rounded-full bg-[#E2B887]" style="width:${percent}%"></div></div>
        </div>`;
      }).join('')
      : '<p class="text-xs text-[#A38A7E]">Add bills or typical spending to see your breakdown.</p>';
  }

  function renderRecommendation() {
    const element = document.getElementById('home-recommendation');
    if(!element) return;
    const available = state.currentMonthCashflow;
    if(available < 0) {
      element.innerText = 'Start by lowering a bill or one-time expense. You are over budget this month.';
    } else if(state.emergencyFund.enabled && getEmergencyFundTarget() > getEmergencyFundStartingSaved()) {
      element.innerText = `Consider putting some of your $${Math.round(available).toLocaleString()} available money toward your emergency fund first.`;
    } else if(state.goals.length > 0 && state.goals.every(goal =>
      getGoalSavingsTarget(goal) > 0 && getGoalStartingSaved(goal) >= getGoalSavingsTarget(goal))) {
      element.innerText = 'All your goals are complete. Keep your extra money in the HYSA so it can keep earning estimated interest.';
    } else if(state.goals.length === 0) {
      element.innerText = 'Add a goal so you can give your available money a clear purpose.';
    } else {
      element.innerText = `You have about $${Math.round(available).toLocaleString()} available this month. Keep your plan steady and review it next month.`;
    }
  }

  function renderGoalsList() {
    const allocContainer = document.getElementById('goals-list-container');

    if(state.goals.length === 0) {
      allocContainer.innerHTML = `
        <div class="card-dark p-6 rounded-2xl text-center space-y-2 border-dashed border-[#3D2A20]">
          <p class="text-sm text-[#FDFBF7]">No savings goals yet.</p>
          <p class="text-xs text-[#A38A7E]">Add one when you’re ready to start saving for something.</p>
        </div>
      `;
    } else {
      allocContainer.innerHTML = state.goals.map(g => {
        const totalCost = parseFloat(g.totalCost) || 0;
        const targetDown = getGoalSavingsTarget(g);
        const startingSaved = getGoalStartingSaved(g);
        const remaining = Math.max(0, targetDown - startingSaved);
        const allocationPercent = getGoalAllocationPercent(g);
        const monthlyAlloc = getCurrentPeriodInvestmentRoom() * (allocationPercent / 100);
        const recurringAlloc = getMonthlySavingsRoom() * (allocationPercent / 100);
        const r = (state.hysaRate / 100) / 12;
        const monthsToGoal = estimateMonthsToGoal(remaining, recurringAlloc, r);
        const typeSettings = goalTypeSettings[g.type] || goalTypeSettings.general;

        const loanPrincipal = Math.max(0, totalCost - totalCost * getGoalDownPercent(g) / 100);
        const estLoan = calculateMonthlyLoanPayment(loanPrincipal, parseFloat(g.interestRate) || 0, parseFloat(g.loanTermMonths) || 0);

        return `
          <details class="card-dark p-4 rounded-2xl relative">
            <summary class="goal-card-summary cursor-pointer list-none">
              <div class="goal-summary-heading">
                <h4 class="font-bold text-base text-[#FDFBF7] break-words">${escapeHtml(g.name)}</h4>
                <p class="text-xs text-[#A38A7E] mt-1">${typeSettings.label} · Saving for ${typeSettings.target}</p>
              </div>
              <div class="goal-summary-stats rounded-xl bg-[#170F0B] p-3 grid grid-cols-2 items-center gap-3">
                <div>
                  <p class="text-xs text-[#A38A7E]">Planned monthly</p>
                  <p id="contribution-${g.id}" class="text-lg font-extrabold text-[#E2B887]">$${Math.round(monthlyAlloc).toLocaleString()}</p>
                </div>
                <div class="text-right">
                  <p id="time-${g.id}" class="text-xs font-semibold text-emerald-400">${formatGoalTimeline(monthsToGoal)}</p>
                  <p class="text-xs text-[#A38A7E]">to your target</p>
                </div>
              </div>
              <div class="goal-summary-progress">
                <div class="flex justify-between gap-3 text-[11px] text-[#A38A7E]">
                  <span>Progress</span>
                  <span id="progress-label-${g.id}">${formatGoalAmountValue(startingSaved)} of ${formatGoalAmountValue(targetDown)}</span>
                </div>
                <div class="mt-1 h-2 overflow-hidden rounded-full bg-[#170F0B]" role="progressbar" aria-label="${escapeHtml(g.name)} progress" aria-valuemin="0" aria-valuemax="100">
                  <div id="progress-bar-${g.id}" class="h-full rounded-full bg-emerald-500 transition-all" style="width:${targetDown > 0 ? Math.min(100, Math.max(0, startingSaved / targetDown * 100)) : 0}%"></div>
                </div>
              </div>
              ${g.targetDate ? `<p id="deadline-${g.id}" class="text-[11px] ${getGoalDeadlineStatus(g, monthsToGoal).startsWith('On track') ? 'text-emerald-400' : 'text-red-400'}">${getGoalDeadlineStatus(g, monthsToGoal)}</p>` : ''}
            </summary>

            <div class="goal-card-content space-y-3">
              <div class="goal-allocation-panel rounded-xl border border-[#3D2A20] bg-[#170F0B] p-3">
                <label class="text-xs text-[#A38A7E] flex justify-between gap-3 mb-1">
                  <span>${getAllocationMode() === 'dollar' ? 'Monthly savings amount' : 'Monthly savings share'}</span>
                  <span id="val-${g.id}-allocPercent" class="text-xs font-bold text-right ${isEmergencyFundPriorityActiveForCurrentPeriod() ? 'text-red-300 uppercase' : 'text-[#E2B887]'}">${isEmergencyFundPriorityActiveForCurrentPeriod() ? `${getAllocationMode() === 'dollar' ? `$${formatGoalAmountValue(getStoredGoalAllocationAmount(g))}/mo` : `${getStoredGoalAllocationPercent(g)}%`} · Paused` : getAllocationMode() === 'dollar' ? `$${formatGoalAmountValue(getStoredGoalAllocationAmount(g))}/mo` : `${getStoredGoalAllocationPercent(g)}%`}</span>
                </label>
                ${getAllocationMode() === 'dollar'
                  ? `<input id="goal-allocation-${g.id}" type="number" inputmode="decimal" min="0" step="0.01" value="${formatGoalAmountValue(getStoredGoalAllocationAmount(g))}" oninput="handleGoalInput(${g.id}, 'allocAmount', this.value, this)" class="w-full rounded-lg border border-[#3D2A20] bg-[#0F0A08] p-2 text-sm text-[#FDFBF7]">`
                  : `<input id="goal-allocation-${g.id}" type="range" min="0" max="100" step="1" value="${g.allocPercent || 0}" oninput="handleGoalInput(${g.id}, 'allocPercent', this.value)">`}
                <p id="goal-allocation-summary-${g.id}" class="text-[11px] text-[#A38A7E] mt-1"></p>
              </div>

              <div class="border-t border-[#3D2A20] pt-3">
                <div class="flex justify-between items-center gap-3">
                  <h5 class="text-xs font-semibold text-[#E2B887]">Change this plan</h5>
                  <button onclick="requestGoalDeletion(${g.id})" aria-label="Remove ${escapeHtml(g.name)}" class="goal-remove-button text-xs font-semibold px-3 py-2 rounded-lg">Remove</button>
                </div>
                <div class="pt-3 space-y-3">
                  <div class="grid grid-cols-2 gap-2 text-xs">
                    <div class="col-span-2">
                      <label class="text-[10px] text-[#A38A7E]">Total price</label>
                      <input type="text" inputmode="decimal" value="${formatGoalAmountValue(g.totalCost)}" oninput="handleGoalInput(${g.id}, 'totalCost', this.value)" onblur="formatGoalAmount(this)" class="w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]">
                    </div>
                  </div>

                  <details class="goal-more-options rounded-xl border border-[#3D2A20]">
                    <summary class="cursor-pointer list-none text-xs font-semibold text-[#A38A7E] px-3 py-2">More options (optional)</summary>
                  <div class="grid grid-cols-2 gap-2 text-xs px-3 pb-3">
                    <div>
                      <label class="text-[10px] text-[#A38A7E]">Pay upfront (%)</label>
                      <input type="number" min="0" max="100" value="${g.downPercent}" oninput="handleGoalInput(${g.id}, 'downPercent', this.value, this)" class="w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]">
                    </div>
                    <div>
                      <label class="text-[10px] text-[#A38A7E]">Loan rate (%)</label>
                      <input type="number" step="0.25" value="${g.interestRate}" oninput="handleGoalInput(${g.id}, 'interestRate', this.value)" class="w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]">
                    </div>
                    <div>
                      <label class="text-[10px] text-[#A38A7E]">Pay over (months)</label>
                      <input type="number" step="12" value="${g.loanTermMonths}" oninput="handleGoalInput(${g.id}, 'loanTermMonths', this.value)" class="w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]">
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-2 text-xs px-3 pb-3">
                    <label class="text-[10px] text-[#A38A7E]">Target date<input type="date" value="${g.targetDate || ''}" oninput="handleGoalInput(${g.id}, 'targetDate', this.value)" class="mt-1 w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]"></label>
                    <label class="text-[10px] text-[#A38A7E]">Monthly ownership<input type="number" min="0" step="0.01" value="${Number(g.monthlyOwnershipCost) || 0}" oninput="handleGoalInput(${g.id}, 'monthlyOwnershipCost', this.value)" class="mt-1 w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]"></label>
                    <label class="text-[10px] text-[#A38A7E]">One-time costs<input type="number" min="0" step="0.01" value="${Number(g.extraCost) || 0}" oninput="handleGoalInput(${g.id}, 'extraCost', this.value)" class="mt-1 w-full bg-[#170F0B] border border-[#3D2A20] rounded-xl p-3 text-[#FDFBF7]"></label>
                  </div>
                  </details>

                  <div class="mt-3 p-2.5 bg-[#170F0B] rounded-xl flex justify-between text-[11px] border border-[#3D2A20]">
                    <div>
                      <p class="text-[#A38A7E]">Estimated loan amount</p>
                      <p id="fin-${g.id}" class="text-xs font-bold text-[#FDFBF7]">$${Math.round(loanPrincipal).toLocaleString()}</p>
                    </div>
                    <div class="text-right">
                      <p class="text-[#A38A7E]">Estimated monthly payment</p>
                      <p id="loan-${g.id}" class="font-bold text-[#E2B887]">$${estLoan}/mo</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </details>
        `;
      }).join('');
    }

    recalculateRetirementModule();
    updateAllocationControls();
  }

  function renderApp() {
    ensureMonthlyBudget(getMonthKey(new Date()));
    renderMonthSelectors();
    updateSummaryDisplays();
    renderOneOffs();
    renderProfile();
    const goalLimitReached = !state.isPro && state.goals.length >= 2;
    document.getElementById('goal-add-title').textContent =
      goalLimitReached ? 'Unlock more things to save for' : '+ Add something to save for';
    document.getElementById('goal-add-description').textContent =
      goalLimitReached ? 'Upgrade to Pro to add another plan.' : 'For example: a car, trip, computer, or home.';
    document.getElementById('add-goal-btn').textContent =
      goalLimitReached ? 'Upgrade to Pro' : 'Add to my plan';
    document.getElementById('goal-count-badge').innerText = state.isPro
      ? `${state.goals.length} ${state.goals.length === 1 ? 'goal' : 'goals'}`
      : `${state.goals.length}/2 goals`;
    document.getElementById('chart-apy-badge').innerText = 'Estimate';

    [1, 5, 10, 20, 50].forEach(y => {
      const btn = document.getElementById(`hz-${y}`);
      if(btn) {
        btn.className = state.chartHorizonYears === y
          ? "py-1 text-[11px] font-bold rounded-lg bg-brass text-[#170F0B]"
          : "py-1 text-[11px] font-bold rounded-lg text-[#A38A7E]";
      }
    });

    // Render Home Carousel
    const carousel = document.getElementById('home-goals-carousel');
    let carouselHtml = state.goals.length === 0 ? `
      <div class="card-dark p-4 rounded-2xl min-w-[240px] flex-shrink-0 space-y-2 text-center">
        <p class="text-xs text-[#A38A7E]">No goals added yet.</p>
        <button onclick="switchTab('goals')" class="text-xs text-[#E2B887] font-bold">Add Goal →</button>
      </div>
    ` : state.goals.map(g => {
      const targetDown = getGoalSavingsTarget(g);
      const startingSaved = getGoalStartingSaved(g);
      const allocationPercent = getGoalAllocationPercent(g);
      const monthlyAlloc = getCurrentPeriodInvestmentRoom() * (allocationPercent / 100);
      const months = getGoalTimelineMonths(g);
      const typeSettings = goalTypeSettings[g.type] || goalTypeSettings.general;
      const alreadyComplete = targetDown > 0 && startingSaved >= targetDown;
      const paused = isGoalPausedForEmergencyFund(g);
      const complete = alreadyComplete && !paused;

      return `
        <div class="card-dark p-4 rounded-2xl min-w-[240px] flex-shrink-0 space-y-2">
          <div class="flex justify-between items-start">
            <h4 class="font-bold text-xs text-[#FDFBF7] truncate max-w-[140px]">${escapeHtml(g.name)}</h4>
            <span class="text-[10px] ${complete ? 'bg-emerald-950/60 text-emerald-300' : 'bg-brass/20 text-[#E2B887]'} px-2 py-0.5 rounded">${paused ? 'Paused' : complete ? 'Complete' : `$${Math.round(monthlyAlloc).toLocaleString()} this month`}</span>
          </div>
          <p class="text-[10px] text-[#A38A7E]">${typeSettings.label}</p>
          <div class="text-xs text-[#A38A7E]">Savings target: <span class="text-[#FDFBF7] font-bold">$${Math.round(targetDown).toLocaleString()}</span></div>
          <div class="text-xs text-[#A38A7E]">${paused ? `Purchase paused until your emergency fund is full. $${formatGoalAmountValue(startingSaved)} stays assigned to this goal.` : complete ? 'This goal is complete. Extra money moves to your next goal or HYSA.' : `Going toward it this month: <span id="home-monthly-contribution-${g.id}" class="text-[#FDFBF7] font-bold">$${Math.round(monthlyAlloc).toLocaleString()}</span>`}</div>
          ${complete ? '' : `<div class="text-xs text-[#A38A7E]">Estimated time: <span id="home-time-${g.id}" class="text-emerald-400 font-bold">${formatGoalTimeline(months)}</span></div>`}
        </div>
      `;
    }).join('');

    const emergencyTarget = getEmergencyFundTarget();
    const emergencySaved = getEmergencyFundStartingSaved();
    const emergencyProgress = emergencyTarget > 0
      ? Math.min(100, emergencySaved / emergencyTarget * 100)
      : 0;
    const emergencyMonthly = getCurrentPeriodEmergencyFundContribution();
    carouselHtml += `
      <div class="card-dark p-4 rounded-2xl min-w-[240px] flex-shrink-0 space-y-2 border-emerald-500/30">
        <div class="flex justify-between items-start">
          <h4 class="flex items-center gap-1.5 font-bold text-xs text-emerald-400"><svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v5c0 4.7 2.9 8.6 7 10 4.1-1.4 7-5.3 7-10V6l-7-3Z"/><path d="M12 8v6M9 11h6"/></svg>Emergency fund</h4>
          <span class="text-[10px] bg-emerald-950/60 text-emerald-400 px-2 py-0.5 rounded">$${Math.round(emergencyMonthly).toLocaleString()} this month</span>
        </div>
        <div class="text-xs text-[#A38A7E]"><span id="home-emergency-fund-target">$${Math.round(emergencyTarget).toLocaleString()} target</span> · <span id="home-emergency-fund-progress">${emergencyProgress.toFixed(0)}% funded</span></div>
        <div class="text-xs text-[#A38A7E]">Going toward it this month: <span id="home-emergency-fund-contribution" class="text-[#FDFBF7] font-bold">$${Math.round(emergencyMonthly).toLocaleString()}</span></div>
        <div class="text-xs text-[#A38A7E]">Estimated time: <span id="home-time-emergency-fund" class="text-emerald-400 font-bold"></span></div>
      </div>
    `;

    const retAlloc = getRetirementAllocationPercent();
    const retMonthly = getCurrentPeriodInvestmentRoom() * (retAlloc / 100);
    carouselHtml += `
      <div class="card-dark p-4 rounded-2xl min-w-[240px] flex-shrink-0 space-y-2 border-emerald-500/30">
        <div class="flex justify-between items-start">
          <h4 class="flex items-center gap-1.5 font-bold text-xs text-emerald-400"><svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 4c-8 0-14 3-14 10a6 6 0 0 0 6 6c7 0 10-6 8-16Z"/><path d="M4 21c3-5 7-8 13-11"/></svg>Retirement savings</h4>
          <span class="text-[10px] bg-emerald-950/60 text-emerald-400 px-2 py-0.5 rounded">$${Math.round(retMonthly).toLocaleString()} this month</span>
        </div>
        <div class="text-xs text-[#A38A7E]">Going toward retirement this month: <span id="home-retirement-contribution" class="text-[#FDFBF7] font-bold">$${Math.round(retMonthly)}</span></div>
      </div>
    `;
    carousel.innerHTML = carouselHtml;

    renderExpensesList();
    renderGoalsList();
    updateAllocationControls();
    renderChart();
    renderSquad();
    updateProTestToggle();
    state.goals.forEach(goal => recalculateGoalCard(goal.id));
  }

  function renderChart() {
    const totalAllocPct = getTotalAllocationPercent();
    const allocationScale = totalAllocPct > 100 ? 100 / totalAllocPct : 1;
    const horizonMonths = state.chartHorizonYears * 12;
    const currentAge = parseFloat(state.retirement.currAge) || 20;
    const targetAge = parseFloat(state.retirement.targetAge) || 60;
    const retirementMonths = Math.max(12, (targetAge - currentAge) * 12);
    const projectionMonths = Math.max(horizonMonths, retirementMonths, 1200);
    const hysaRate = (parseFloat(state.hysaRate) || 0) / 1200;
    let initialSurplus = 0;
    const sharedSavings = getSharedSavingsDistribution();
    const emergencyTarget = getEmergencyFundTarget();
    const emergencyFundAllocationPercent = getEmergencyFundAllocationPercent();
    const emergencyGoal = {
      id: 'emergency-fund',
      name: 'Emergency fund',
      type: 'emergency',
      totalCost: emergencyTarget || 1,
      startingSaved: sharedSavings.emergencyFund,
      downPercent: 100,
      allocPercent: emergencyFundAllocationPercent
    };
    const projectedGoals = emergencyFundAllocationPercent > 0 || sharedSavings.emergencyFund > 0
      ? [...state.goals, emergencyGoal]
      : state.goals;
    const goalFunds = projectedGoals.map(goal => {
      const isEmergencyFund = goal.type === 'emergency';
      const targetDown = isEmergencyFund
        ? emergencyTarget || sharedSavings.emergencyFund
      : getGoalSavingsTarget(goal);
      const fund = {
        goal,
        balance: isEmergencyFund
          ? sharedSavings.emergencyFund
          : sharedSavings.goalBalances.get(goal.id) || 0,
        targetDown,
        monthlyContribution: getMonthlySavingsRoom() *
          ((isEmergencyFund ? emergencyFundAllocationPercent : getStoredGoalAllocationPercent(goal)) / 100) * allocationScale,
        deferredUntilEmergencyFund: !isEmergencyFund && isGoalPausedForEmergencyFund(goal),
        isEmergencyFund,
        reachedMonth: null,
        active: true
      };
      if((parseFloat(goal.totalCost) || 0) > 0 && fund.balance >= targetDown) {
        if(isEmergencyFund) {
          fund.reachedMonth = 0;
          fund.active = false;
          initialSurplus += Math.max(0, fund.balance - fund.targetDown);
          fund.balance = Math.min(fund.balance, fund.targetDown);
          return fund;
        }
        if(fund.deferredUntilEmergencyFund) return fund;
        initialSurplus += fund.balance - targetDown;
        fund.balance = targetDown;
        fund.reachedMonth = 0;
        fund.active = false;
      }
      return fund;
    });

    let retirementBalance = Math.max(0, Number(state.retirement.startingBalance) || Number(state.balances.retirementSavings) || 0);
    let unallocatedBalance = sharedSavings.unallocated;
    const retirementRate = (parseFloat(state.retirement.returnRate) || 0) / 1200;
    const retirementMatchMultiplier = 1 + Math.max(0, Math.min(100, Number(state.retirement.employerMatchPercent) || 0)) / 100;
    const retirementContribution = getMonthlySavingsRoom() *
      (getStoredRetirementAllocationPercent() / 100) * allocationScale * retirementMatchMultiplier;
    const currentAllocationBase = getCurrentPeriodInvestmentRoom();
    const currentRetirementAllocation = currentAllocationBase *
      (getRetirementAllocationPercent() / 100) * allocationScale;
    const currentRetirementContribution = currentRetirementAllocation * retirementMatchMultiplier;
    const redirectSurplus = (amount, month) => {
      let remaining = amount;
      while(remaining > 0) {
        const emergencyFundReachedThisMonth = goalFunds.some(fund =>
          fund.isEmergencyFund && !fund.active && fund.reachedMonth === month);
        const activeFunds = goalFunds.filter(fund =>
          fund.active && !(emergencyFundReachedThisMonth && fund.deferredUntilEmergencyFund));
        if(activeFunds.length === 0) {
          unallocatedBalance += remaining;
          return;
        }

        const emergencyFundActive = activeFunds.some(fund => fund.isEmergencyFund);
        const receivingFunds = emergencyFundActive
          ? activeFunds.filter(fund => fund.isEmergencyFund)
          : activeFunds;
        const activeAllocation = receivingFunds.reduce((sum, fund) =>
          sum + (fund.isEmergencyFund
            ? emergencyFundAllocationPercent
            : getStoredGoalAllocationPercent(fund.goal)), 0);
        let nextSurplus = 0;
        receivingFunds.forEach(fund => {
          const allocation = activeAllocation > 0
            ? remaining * (fund.isEmergencyFund
              ? emergencyFundAllocationPercent
              : getStoredGoalAllocationPercent(fund.goal)) / activeAllocation
            : remaining / receivingFunds.length;
          fund.balance += allocation;
          if((parseFloat(fund.goal.totalCost) || 0) > 0 && fund.balance >= fund.targetDown) {
            nextSurplus += fund.balance - fund.targetDown;
            fund.balance = fund.isEmergencyFund ? fund.targetDown : 0;
            fund.reachedMonth = month;
            fund.active = false;
          }
        });
        remaining = nextSurplus;
      }
    };
    redirectSurplus(initialSurplus, 0);
    const portfolioValues = [goalFunds.reduce((sum, fund) => sum + fund.balance, retirementBalance) + unallocatedBalance];
    const retirementValues = [Math.round(retirementBalance)];

    for(let month = 1; month <= projectionMonths; month++) {
      const previousUnallocatedBalance = unallocatedBalance;
      unallocatedBalance = previousUnallocatedBalance * (1 + hysaRate);
      goalFunds.filter(fund => fund.isEmergencyFund && !fund.active)
        .forEach(fund => {
          fund.balance *= 1 + hysaRate;
        });
      const activeFunds = goalFunds.filter(fund => fund.active);
      const emergencyFundActive = activeFunds.some(fund => fund.isEmergencyFund);
      let completionSurplus = 0;
      const currentMonthRetirementContribution = month === 1
        ? currentRetirementContribution
        : retirementContribution;
      if(activeFunds.length > 0) {
        const monthRetirementContribution = emergencyFundActive && month !== 1
          ? 0
          : currentMonthRetirementContribution;
        const contributionBase = month === 1 ? currentAllocationBase : getMonthlySavingsRoom();
        const receivingFunds = emergencyFundActive
          ? activeFunds.filter(fund => fund.isEmergencyFund)
          : activeFunds;
        const activeGoalFunds = receivingFunds.filter(fund => !fund.isEmergencyFund);
        const activeGoalAllocation = activeGoalFunds.reduce((sum, fund) =>
          sum + getStoredGoalAllocationPercent(fund.goal), 0);
        const goalContributionPool = emergencyFundActive
          ? contributionBase * allocationScale -
            (month === 1 ? currentRetirementAllocation : 0)
          : contributionBase * Math.max(0, 1 - getStoredRetirementAllocationPercent() / 100) * allocationScale;
        let allocatedGoalContribution = 0;
        receivingFunds.forEach(fund => {
          const allocationPercent = fund.isEmergencyFund
            ? 100
            : activeGoalAllocation > 0
              ? getStoredGoalAllocationPercent(fund.goal) / activeGoalAllocation * 100
              : 0;
          const contribution = fund.isEmergencyFund
            ? goalContributionPool
            : goalContributionPool * (allocationPercent / 100);
          allocatedGoalContribution += contribution;
          fund.balance = fund.balance * (1 + hysaRate) + contribution;
          if((parseFloat(fund.goal.totalCost) || 0) > 0 && fund.balance >= fund.targetDown) {
            if(fund.isEmergencyFund) {
              completionSurplus += Math.max(0, fund.balance - fund.targetDown);
              fund.balance = Math.min(fund.balance, fund.targetDown);
            } else {
              completionSurplus += Math.max(0, fund.balance - fund.targetDown);
              fund.balance = 0;
            }
            fund.reachedMonth = month;
            fund.active = false;
          }
        });
        if(!emergencyFundActive && allocatedGoalContribution < goalContributionPool) {
          unallocatedBalance += goalContributionPool - allocatedGoalContribution;
        }
      } else {
        retirementBalance = retirementBalance * (1 + retirementRate) + currentMonthRetirementContribution;
        const contributionBase = month === 1 ? currentAllocationBase : getMonthlySavingsRoom();
        unallocatedBalance += contributionBase *
          Math.max(0, 1 - getStoredRetirementAllocationPercent() / 100) * allocationScale;
      }

      if(activeFunds.length > 0) {
        const monthRetirementContribution = emergencyFundActive && month !== 1
          ? 0
          : currentMonthRetirementContribution;
        retirementBalance = retirementBalance * (1 + retirementRate) + monthRetirementContribution;
        redirectSurplus(completionSurplus, month);
      }
      if(month <= horizonMonths) {
        portfolioValues.push(Math.round(goalFunds.reduce((sum, fund) => sum + fund.balance, retirementBalance) + unallocatedBalance));
      }
      if(month <= retirementMonths) retirementValues.push(Math.round(retirementBalance));
    }

    goalFunds.forEach(fund => {
      if(fund.isEmergencyFund) return;
      const time = fund.reachedMonth === null
        ? 'Not set yet'
        : formatGoalTimeline(fund.reachedMonth);
      const timeEl = document.getElementById(`time-${fund.goal.id}`);
      const homeTimeEl = document.getElementById(`home-time-${fund.goal.id}`);
      if(timeEl) timeEl.innerText = time;
      if(homeTimeEl) homeTimeEl.innerText = time;
    });
    const nestEggEl = document.getElementById('ret-nest-egg-val');
    if(nestEggEl) nestEggEl.innerText = `$${retirementValues[retirementValues.length - 1].toLocaleString()}`;

    const chartLabels = Array.from({ length: horizonMonths + 1 }, (_, month) => {
      if(month === 0) return 'Now';
      if(state.chartHorizonYears === 1 && month % 3 === 0) return `${month}M`;
      return month % 12 === 0 ? `${month / 12}Y` : '';
    });
    const accentColor = getThemeColor('--theme-accent') || '#E2B887';
    const mutedColor = getThemeColor('--theme-muted') || '#A38A7E';
    const borderColor = getThemeColor('--theme-border-subtle') || '#2A1C14';
    const goalColors = [accentColor, '#F87171', '#60A5FA', '#A3E635', '#C084FC', '#FB923C'];
    const goalMilestones = goalFunds
      .filter(fund => fund.reachedMonth !== null && fund.reachedMonth <= horizonMonths)
      .sort((a, b) => a.reachedMonth - b.reachedMonth ||
        Number(b.isEmergencyFund) - Number(a.isEmergencyFund))
      .map((fund, index) => ({
        label: fund.isEmergencyFund
          ? `Emergency fund reached · $${fund.targetDown.toLocaleString()} target`
          : `${fund.goal.name} purchased · $${fund.targetDown.toLocaleString()} down`,
        color: goalColors[index % goalColors.length],
        pointStyle: 'circle',
        data: portfolioValues.map((value, month) => month === fund.reachedMonth ? value : null)
      }));
    const selectionGuidePlugin = {
      id: 'selectionGuide',
      afterDraw(chart) {
        const active = chart.getActiveElements();
        if(!active.length) return;
        const x = active[0].element.x;
        const area = chart.chartArea;
        const context = chart.ctx;
        context.save();
        context.beginPath();
        context.moveTo(x, area.top);
        context.lineTo(x, area.bottom);
        context.lineWidth = 1.5;
        context.setLineDash([4, 4]);
        context.strokeStyle = accentColor;
        context.stroke();
        context.restore();
      }
    };
    const milestoneMarkerPlugin = {
      id: 'milestoneMarkerSpread',
      afterDatasetsDraw(chart) {
        const groupedMarkers = new Map();
        chart.data.datasets.slice(1).forEach((dataset, index) => {
          dataset.data.forEach((value, dataIndex) => {
            if(value === null) return;
            const element = chart.getDatasetMeta(index + 1).data[dataIndex];
            const markers = groupedMarkers.get(dataIndex) || [];
            markers.push({ dataset, element });
            groupedMarkers.set(dataIndex, markers);
          });
        });

        const context = chart.ctx;
        groupedMarkers.forEach(markers => {
          markers.forEach((marker, index) => {
            const offset = (index - (markers.length - 1) / 2) * 12;
            const radius = 7;
            context.save();
            context.translate(marker.element.x + offset, marker.element.y);
            context.beginPath();
            context.arc(0, 0, radius, 0, Math.PI * 2);
            context.fillStyle = marker.dataset.backgroundColor;
            context.strokeStyle = marker.dataset.pointBorderColor;
            context.lineWidth = marker.dataset.pointBorderWidth;
            context.fill();
            context.stroke();
            context.restore();
          });
        });
      }
    };
    const updateChartSelection = (chart, elementId, isRetirement = false) => {
      const active = chart.getActiveElements();
      const element = document.getElementById(elementId);
      if(!active.length || !element) return;
      const index = active[0].index;
      const value = Number(chart.data.datasets[0].data[index]) || 0;
      const label = isRetirement
        ? `Age ${retirementLabels[index] || Math.round(currentAge + index / 12)}`
        : formatProjectionMonth(index);
      element.innerHTML = `<span class="font-bold text-[#E2B887]">${label}</span><span class="mx-1 text-[#806344]">·</span><span>$${Math.round(value).toLocaleString()}</span>`;
      chart.update('none');
    };

    const ctx = document.getElementById('homeChart').getContext('2d');
    if(homeChart) homeChart.destroy();

    homeChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: chartLabels,
        datasets: [{
          label: 'Savings after goal purchases',
          data: portfolioValues,
          borderColor: accentColor,
          backgroundColor: `${accentColor}22`,
          pointRadius: 0,
          fill: true,
          tension: 0.15
        }, ...goalMilestones.map(milestone => ({
          label: milestone.label,
          data: milestone.data,
          showLine: false,
          borderColor: milestone.color,
          backgroundColor: milestone.color,
          pointStyle: milestone.pointStyle,
          pointRadius: 0,
          pointHoverRadius: 0,
          pointBorderColor: getThemeColor('--theme-text') || '#FDFBF7',
          pointBorderWidth: 2
        }))]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false, axis: 'x' },
        plugins: {
          legend: { display: true, labels: { color: mutedColor, boxWidth: 8, font: { size: 9 } } },
          tooltip: { enabled: false }
        },
        scales: {
          x: { grid: { color: borderColor }, ticks: { color: mutedColor, font: { size: 10 } } },
          y: { grid: { color: borderColor }, ticks: { color: mutedColor, font: { size: 10 }, callback: value => `$${Number(value).toLocaleString()}` } }
        }
      },
      plugins: [selectionGuidePlugin, milestoneMarkerPlugin]
    });
    homeChart.options.onClick = (event, elements) => {
      if(!elements.length) return;
      homeChart.setActiveElements([{ datasetIndex: 0, index: elements[0].index }]);
      updateChartSelection(homeChart, 'home-chart-selection');
    };

    const retirementLabels = Array.from({ length: retirementMonths + 1 }, (_, month) => {
      if(month === 0) return `${currentAge}`;
      return month % 12 === 0 ? `${currentAge + month / 12}` : '';
    });
    document.getElementById('home-retirement-summary').innerText = `$${retirementValues[retirementValues.length - 1].toLocaleString()} at age ${currentAge + retirementMonths / 12}`;

    const retirementCtx = document.getElementById('retirementChart').getContext('2d');
    if(retirementChart) retirementChart.destroy();
    retirementChart = new Chart(retirementCtx, {
      type: 'line',
      data: {
        labels: retirementLabels,
        datasets: [{
          label: 'Projected retirement balance',
          data: retirementValues,
          borderColor: accentColor,
          backgroundColor: `${accentColor}22`,
          pointRadius: 0,
          fill: true,
          tension: 0.2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false, axis: 'x' },
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false }
        },
        scales: {
          x: { title: { display: true, text: 'Age', color: mutedColor, font: { size: 10 } }, grid: { color: borderColor }, ticks: { color: mutedColor, font: { size: 10 } } },
          y: { grid: { color: borderColor }, ticks: { color: mutedColor, font: { size: 10 }, callback: value => `$${Number(value).toLocaleString()}` } }
        }
      },
      plugins: [selectionGuidePlugin]
    });
    retirementChart.options.onClick = (event, elements) => {
      if(!elements.length) return;
      retirementChart.setActiveElements([{ datasetIndex: 0, index: elements[0].index }]);
      updateChartSelection(retirementChart, 'retirement-chart-selection', true);
    };
  }

  function renderSquad() {
    const squadContainer = document.getElementById('squad-list-container');
    if(state.goals.length === 0) {
      squadContainer.innerHTML = `
        <div class="card-dark p-5 rounded-2xl text-center space-y-3">
          <p class="text-sm text-[#FDFBF7]">Add a savings goal to compare monthly progress.</p>
          <button onclick="switchTab('goals')" class="text-xs text-[#E2B887] font-bold">Create a goal →</button>
        </div>
      `;
      return;
    }

    const goal = state.goals.find(item => String(item.id) === String(state.squadGoalId)) || state.goals[0];
    state.squadGoalId = goal.id;
    const target = (Number(goal.totalCost) || 0) * (getGoalDownPercent(goal) / 100);
    const monthlyContribution = getCurrentPeriodInvestmentRoom() * (getGoalAllocationPercent(goal) / 100);
    const monthlyProgress = target > 0 ? monthlyContribution / target * 100 : 0;
    const friends = [
      { initials: 'AM', name: 'Alex M.', goal: 'Porsche 911 GT3', monthlyProgress: 2.4 },
      { initials: 'JR', name: 'Jordan R.', goal: 'Travel fund', monthlyProgress: 1.8 }
    ];
    const progressCard = (person, value, isYou = false) => `
      <div class="card-dark p-3 rounded-2xl space-y-2 ${isYou ? 'border-brass' : 'opacity-90'}">
        <div class="flex justify-between items-center">
          <div class="flex items-center space-x-3 min-w-0">
            <div class="w-10 h-10 flex-shrink-0 rounded-full ${isYou ? 'bg-brass/20 text-[#E2B887]' : 'bg-white/10 text-[#FDFBF7]'} flex items-center justify-center font-bold">${person.initials}</div>
            <div class="min-w-0">
              <h4 class="font-bold text-sm text-[#FDFBF7]">${escapeHtml(person.name)}</h4>
              <p class="text-xs text-[#A38A7E] truncate">${escapeHtml(person.goal)}</p>
            </div>
          </div>
          <div class="text-right pl-2">
            <span class="text-sm font-bold ${isYou ? 'text-[#E2B887]' : 'text-[#FDFBF7]'}">${value.toFixed(1)}%</span>
            <p class="text-[10px] text-[#A38A7E]">of goal / month</p>
          </div>
        </div>
        <div class="h-1.5 rounded-full bg-[#170F0B] overflow-hidden" role="progressbar" aria-label="${escapeHtml(person.name)} monthly goal progress" aria-valuenow="${value.toFixed(1)}" aria-valuemin="0" aria-valuemax="100">
          <div class="h-full rounded-full ${isYou ? 'bg-brass' : 'bg-white/50'}" style="width:${Math.min(100, value)}%"></div>
        </div>
      </div>
    `;

    squadContainer.innerHTML = `
      <label for="squad-goal-select" class="block text-xs font-semibold text-[#A38A7E]">Choose the goal to compare</label>
      <select id="squad-goal-select" onchange="setSquadGoal(this.value)" class="w-full bg-[#170F0B] border border-[#3D2A20] text-sm text-[#FDFBF7] rounded-xl p-3">
        ${state.goals.map(item => `<option value="${escapeHtml(String(item.id))}" ${String(item.id) === String(goal.id) ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}
      </select>
      <h2 class="pt-2 text-xs font-bold uppercase tracking-wide text-[#A38A7E]">Monthly progress comparison</h2>
      ${progressCard({ initials: 'WM', name: 'You', goal: goal.name }, monthlyProgress, true)}
      ${friends.map(friend => progressCard(friend, friend.monthlyProgress)).join('')}
      <p class="text-[10px] leading-relaxed text-[#A38A7E]">Progress is shown as a percentage of the savings target added this month—not as a dollar amount or your current balance. Friend profiles are examples; friend syncing isn’t connected yet.</p>
    `;
  }

  function setSquadGoal(goalId) {
    const goal = state.goals.find(item => String(item.id) === String(goalId));
    if(!goal) return;
    state.squadGoalId = goal.id;
    saveData();
    renderSquad();
  }

  function triggerHaptic(style = 'LIGHT', duration = 8) {
    const nativeHaptics = window.Capacitor?.Plugins?.Haptics;
    if(nativeHaptics?.impact) {
      nativeHaptics.impact({ style }).catch(error => {
        console.warn('Native haptics are unavailable.', error);
      });
      return;
    }
    if(typeof navigator.vibrate === 'function') navigator.vibrate(duration);
  }

  let appAudioContext = null;

  function playAppSound(kind = 'tap') {
    if(!state.soundEnabled) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if(!AudioContextClass) return;
    try {
      appAudioContext ||= new AudioContextClass();
      if(appAudioContext.state === 'suspended') appAudioContext.resume();

      const now = appAudioContext.currentTime;
      const notes = kind === 'success'
        ? [{ frequency: 523.25, start: 0, length: 0.08 }, { frequency: 659.25, start: 0.09, length: 0.12 }]
        : kind === 'warning'
          ? [{ frequency: 196, start: 0, length: 0.11 }]
          : [{ frequency: 220, start: 0, length: 0.028 }];

      notes.forEach(note => {
        const oscillator = appAudioContext.createOscillator();
        const gain = appAudioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(note.frequency, now + note.start);
        gain.gain.setValueAtTime(0.0001, now + note.start);
        gain.gain.exponentialRampToValueAtTime(kind === 'tap' ? 0.018 : 0.035, now + note.start + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.length);
        oscillator.connect(gain);
        gain.connect(appAudioContext.destination);
        oscillator.start(now + note.start);
        oscillator.stop(now + note.start + note.length + 0.02);
      });
    } catch(error) {
      console.warn('App sounds are unavailable.', error);
    }
  }

  function toggleSounds() {
    state.soundEnabled = !state.soundEnabled;
    if(state.soundEnabled) playAppSound('success');
    saveData();
    updateSoundToggle();
  }

  function updateSoundToggle() {
    const toggle = document.getElementById('sound-toggle');
    if(!toggle) return;
    toggle.textContent = state.soundEnabled ? 'Sounds on' : 'Sounds off';
    toggle.setAttribute('aria-pressed', String(state.soundEnabled));
  }

  function navigateBySwipe(currentTab, deltaX, deltaY) {
    if(Math.abs(deltaX) < 50 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;

    const swipeTabs = ['home', 'goals', 'oneoffs', 'cashflow', 'profile'];
    const currentIndex = swipeTabs.indexOf(currentTab);
    const nextIndex = currentIndex + (deltaX < 0 ? 1 : -1);
    if(currentIndex >= 0 && nextIndex >= 0 && nextIndex < swipeTabs.length) {
      triggerHaptic('MEDIUM', 12);
      switchTab(swipeTabs[nextIndex], deltaX < 0 ? 'left' : 'right');
    }
  }

  let mouseSwipeStart = null;
  document.addEventListener('pointerdown', event => {
    if(!(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if(button && !button.disabled) {
      triggerHaptic();
      playAppSound('tap');
    }
    if(event.pointerType !== 'mouse' || event.button !== 0) return;

    const page = event.target.closest('main[id^="tab-"]:not(.hidden)');
    if(!page || event.target.closest('button, a, input, select, textarea, summary, canvas, [contenteditable="true"]')) return;

    let element = event.target;
    while(element && element !== document.body) {
      const overflowX = window.getComputedStyle(element).overflowX;
      if((overflowX === 'auto' || overflowX === 'scroll') && element.scrollWidth > element.clientWidth) return;
      element = element.parentElement;
    }

    mouseSwipeStart = {
      x: event.clientX,
      y: event.clientY,
      tab: page.id.replace('tab-', ''),
      page
    };
  }, { capture: true });

  document.addEventListener('pointermove', event => {
    if(!mouseSwipeStart || event.pointerType !== 'mouse' || !(event.buttons & 1)) return;

    const deltaX = event.clientX - mouseSwipeStart.x;
    const deltaY = event.clientY - mouseSwipeStart.y;
    if(Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY)) {
      mouseSwipeStart.page.classList.add('tab-swipe-dragging');
      event.preventDefault();
    }
  }, { passive: false, capture: true });

  document.addEventListener('pointerup', event => {
    if(!mouseSwipeStart || event.pointerType !== 'mouse') return;

    const start = mouseSwipeStart;
    mouseSwipeStart = null;
    start.page.classList.remove('tab-swipe-dragging');
    navigateBySwipe(start.tab, event.clientX - start.x, event.clientY - start.y);
  }, { capture: true });

  document.addEventListener('pointercancel', () => {
    if(mouseSwipeStart) mouseSwipeStart.page.classList.remove('tab-swipe-dragging');
    mouseSwipeStart = null;
  }, { capture: true });

  let touchStart = null;
  document.addEventListener('touchstart', event => {
    touchStart = null;
    if(event.touches.length !== 1 || !(event.target instanceof Element)) return;

    const page = document.querySelector('main[id^="tab-"]:not(.hidden)');
    if(!page || event.target.closest('input[type="range"], [contenteditable="true"]')) return;

    let element = event.target;
    while(element && element !== document.body) {
      const overflowX = window.getComputedStyle(element).overflowX;
      if((overflowX === 'auto' || overflowX === 'scroll') && element.scrollWidth > element.clientWidth) return;
      element = element.parentElement;
    }

    touchStart = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
      tab: page.id.replace('tab-', '')
    };
  }, { passive: true, capture: true });

  document.addEventListener('touchmove', event => {
    if(!touchStart || event.touches.length !== 1) return;

    const deltaX = event.touches[0].clientX - touchStart.x;
    const deltaY = event.touches[0].clientY - touchStart.y;
    if(Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY)) {
      event.preventDefault();
    }
  }, { passive: false, capture: true });

  document.addEventListener('touchend', event => {
    if(!touchStart || event.changedTouches.length !== 1) return;

    const deltaX = event.changedTouches[0].clientX - touchStart.x;
    const deltaY = event.changedTouches[0].clientY - touchStart.y;
    const currentTab = touchStart.tab;
    touchStart = null;
    navigateBySwipe(currentTab, deltaX, deltaY);
  }, { passive: true, capture: true });

  document.addEventListener('touchcancel', () => {
    touchStart = null;
  }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if(replacingDeviceDataWithCloud) return;
    if(document.visibilityState === 'hidden' && state.profile) {
      saveData();
      flushQueuedAccountSync();
    } else if(document.visibilityState === 'visible' && syncAccount && accountSyncReady) {
      checkAccountUpdates();
    }
  });

  const STARTUP_SCREEN_DURATION_MS = 2500;
  let startupScreenDismissTimer = null;

  function scheduleStartupScreenDismiss(delay, returnTab = null) {
    window.clearTimeout(startupScreenDismissTimer);
    startupScreenDismissTimer = window.setTimeout(() => {
      if(returnTab) switchTab(returnTab, null, true);
      document.getElementById('startup-screen').classList.add('startup-screen-done');
      startupScreenDismissTimer = null;
    }, delay);
  }

  function getStartupReturnTab() {
    const setupStep = isSetupInProgress()
      ? setupGuideSteps.find(step => step.id === state.profile?.setupStep)
      : null;
    return setupStep?.tab || 'home';
  }

  function replayStartupScreen() {
    if(!developerToolsUnlocked) return;
    const startupScreen = document.getElementById('startup-screen');
    startupScreen.classList.add('startup-screen-replay-reset');
    void startupScreen.offsetWidth;
    startupScreen.classList.remove('startup-screen-done', 'startup-screen-replay-reset');

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    scheduleStartupScreenDismiss(reducedMotion ? 0 : STARTUP_SCREEN_DURATION_MS, getStartupReturnTab());
  }

  window.onload = async () => {
    await loadSavedData();
    initializeAccountSync();
    applyColorScheme();
    prepareOnboarding();
    document.getElementById('onboarding-dialog').addEventListener('cancel', event => event.preventDefault());
    document.getElementById('account-data-conflict-dialog').addEventListener('cancel', event => event.preventDefault());
    updateProTestToggle();
    updateSoundToggle();
    document.getElementById('developer-password-dialog').addEventListener('close', () => {
      document.getElementById('developer-password').value = '';
    });
    selectedOneOffMonth = getMonthKey(new Date());
    setTransactionDateForMonth(selectedOneOffMonth);
    document.getElementById('slider-hysa').value = state.hysaRate;
    document.getElementById('num-hysa').value = state.hysaRate;
    document.getElementById('check-amount').value = state.paycheckAmount;
    document.getElementById('pay-frequency').value = state.payPeriodsPerYear;
    state.paycheckAmounts.forEach((amount, index) => {
      document.getElementById(`recent-check-${index + 1}`).value = amount;
    });
    const usesRecentChecks = state.payPeriodsPerYear === 26 || state.payPeriodsPerYear === 52;
    document.getElementById('single-paycheck-field').classList.toggle('hidden', usesRecentChecks);
    document.getElementById('recent-paychecks').classList.toggle('hidden', !usesRecentChecks);

    // Set Roth IRA initial input values
    document.getElementById('ret-curr-age').value = state.retirement.currAge;
    document.getElementById('ret-target-age').value = state.retirement.targetAge;
    document.getElementById('ret-starting-balance').value = state.retirement.startingBalance || 0;
    document.getElementById('ret-employer-match').value = state.retirement.employerMatchPercent || 0;
    document.getElementById('ret-rate-slider').value = state.retirement.returnRate;
    document.getElementById('ret-alloc-slider').value = getAllocationMode() === 'dollar'
      ? getStoredRetirementAllocationAmount()
      : state.retirement.allocPercent;
    Object.entries(state.variableExpenses).forEach(([field, amount]) => {
      const input = document.querySelector(`[oninput="handleVariableExpenseInput('${field}', this.value)"]`);
      if(input) input.value = amount;
    });
    updateDebtPayoffEstimate();

    calculateIncome();
    renderOneOffs();
    updateFormActions();
    renderApp();
    if(!state.profile) {
      document.getElementById('onboarding-dialog').showModal();
    } else {
      document.getElementById('home-greeting').textContent = `Welcome, ${state.profile.name}`;
      if(!state.profile.setupComplete) startSetupGuide();
    }
    const startupScreenStartedAt = performance.now();
    document.documentElement.classList.remove('theme-loading');
    if('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      const hadServiceWorkerController = Boolean(navigator.serviceWorker.controller);
      let reloadedForServiceWorkerUpdate = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if(hadServiceWorkerController && !reloadedForServiceWorkerUpdate) {
          reloadedForServiceWorkerUpdate = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then(registration => {
          const checkForServiceWorkerUpdate = () => {
            registration.update().catch(error => {
              console.warn('Offline app updates could not be checked.', error);
            });
          };
          checkForServiceWorkerUpdate();
          document.addEventListener('visibilitychange', () => {
            if(document.visibilityState === 'visible') checkForServiceWorkerUpdate();
          });
        })
        .catch(error => {
          console.warn('Offline app shell could not be registered.', error);
        });
    }
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startupScreenDelay = reducedMotion
      ? 0
      : Math.max(0, STARTUP_SCREEN_DURATION_MS - (performance.now() - startupScreenStartedAt));
    scheduleStartupScreenDismiss(startupScreenDelay, getStartupReturnTab());
  };
