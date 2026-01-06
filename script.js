class TaskMasterApp {
    constructor() {
        this.data = {
            tasks: [],
            completedTasks: 0,
            focusTime: 0,
            pomodoroSessions: 0,
            streak: 0,
            weekSetup: null,
            weeklyTargets: {},
            dailyTasks: {},
            dailyStats: {}, // Track daily activity: { 'YYYY-MM-DD': { tasks: 0, completed: 0, focusMinutes: 0 } }
            weeklyStats: {} // Track weekly activity: { 'week-0': { tasks: 0, completed: 0, focusMinutes: 0 } }
        };

        this.currentView = 'dashboard';
        this.currentWeek = 0;
        this.currentDay = 0;
        this.currentStep = 1;

        // Enhanced Timer Properties
        this.timer = {
            currentMode: 'work',
            currentPreset: 'pomodoro',
            isRunning: false,
            isPaused: false,
            seconds: 1500,
            totalSeconds: 1500,
            interval: null,
            sessionCount: 0,
            completedSessions: 0,
            streak: 0,
            focusMode: false,
            lastMinuteWarning: false,
            presets: {
                pomodoro: { work: 25, shortBreak: 5, longBreak: 15, sessions: 4 },
                'deep-work': { work: 45, shortBreak: 10, longBreak: 30, sessions: 3 },
                sprint: { work: 15, shortBreak: 3, longBreak: 10, sessions: 6 },
                custom: { work: 25, shortBreak: 5, longBreak: 15, sessions: 4 }
            },
            settings: {
                workDuration: 25,
                shortBreakDuration: 5,
                longBreakDuration: 15,
                sessionsUntilLongBreak: 4,
                autoStartBreaks: true,
                soundNotifications: true,
                ambientSound: 'none',
                focusReminders: true
            },
            ambientAudio: null
        };

        this.charts = {};

        this.loadData();
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.checkFirstVisit();
        this.setupSchedule();
        this.updateDashboard();
        this.updateTimerStats(); // Initialize timer stats

        if (this.data.weekSetup) {
            this.showWeekContent();
            this.showDayContent();
        }
    }

    loadData() {
        const savedData = localStorage.getItem('taskmaster-data');
        if (savedData) {
            const loadedData = JSON.parse(savedData);
            this.data = { ...this.data, ...loadedData };

            // Data migration: Add missing fields for existing users
            if (!this.data.dailyStats) {
                this.data.dailyStats = {};
            }
            if (!this.data.weeklyStats) {
                this.data.weeklyStats = {};
            }
            if (!this.data.weeklyTargets) {
                this.data.weeklyTargets = {};
            }
            if (!this.data.dailyTasks) {
                this.data.dailyTasks = {};
            }

            // Legacy data migration: Convert UTC ISO date strings to local YYYY-MM-DD format
            if (this.data.weekSetup && this.data.weekSetup.startDate) {
                const startDate = this.data.weekSetup.startDate;
                // Check if it's a legacy ISO string (contains 'T' or 'Z')
                if (startDate.includes('T') || startDate.includes('Z')) {
                    // Convert from ISO to local YYYY-MM-DD format
                    const legacyDate = new Date(startDate);
                    this.data.weekSetup.startDate = this.getLocalDateString(legacyDate);
                    // Save the migrated data immediately
                    this.saveData();
                    console.log('Migrated legacy date format:', startDate, '->', this.data.weekSetup.startDate);
                }
            }
        }

        // Load timer settings
        this.loadTimerSettings();
    }

    saveData() {
        localStorage.setItem('taskmaster-data', JSON.stringify(this.data));
    }

    toggleMobileNav() {
        const navMenu = document.querySelector('.nav-menu');
        const navToggle = document.getElementById('mobile-nav-toggle');

        navMenu.classList.toggle('mobile-open');
        navToggle.classList.toggle('active');

        // Update aria-expanded for accessibility
        const isExpanded = navMenu.classList.contains('mobile-open');
        navToggle.setAttribute('aria-expanded', isExpanded.toString());

        // Close menu when clicking navigation items
        if (isExpanded) {
            const navItems = document.querySelectorAll('.nav-item');
            navItems.forEach(item => {
                item.addEventListener('click', () => {
                    navMenu.classList.remove('mobile-open');
                    navToggle.classList.remove('active');
                    navToggle.setAttribute('aria-expanded', 'false');
                }, { once: true });
            });
        }
    }

    showModal(modalId) {
        document.getElementById(modalId).classList.add('active');
    }

    closeModal(modalId) {
        document.getElementById(modalId).classList.remove('active');
    }

    toggleTheme() {
        const body = document.body;
        const currentTheme = body.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';

        body.setAttribute('data-theme', newTheme);

        const icon = document.querySelector('#theme-toggle i');
        icon.className = newTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';

        localStorage.setItem('taskmaster-theme', newTheme);
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', () => {
                const view = item.dataset.view;
                this.switchView(view);
            });
        });

        // Theme toggle
        document.getElementById('theme-toggle').addEventListener('click', () => {
            this.toggleTheme();
        });

        // Welcome navigation
        document.getElementById('welcome-next').addEventListener('click', () => {
            this.nextWelcomeStep();
        });

        document.getElementById('welcome-prev').addEventListener('click', () => {
            this.prevWelcomeStep();
        });

        document.getElementById('welcome-skip').addEventListener('click', () => {
            this.finishWelcome();
        });

        document.getElementById('welcome-finish').addEventListener('click', () => {
            this.finishWelcome();
        });

        // Week setup
        document.getElementById('setup-weeks-btn').addEventListener('click', () => {
            this.showWeekSetupModal();
        });

        document.getElementById('confirm-setup').addEventListener('click', () => {
            this.processWeekSetup();
        });

        document.getElementById('cancel-setup').addEventListener('click', () => {
            this.closeModal('week-setup-modal');
        });

        // Weekday selection
        document.querySelectorAll('.weekday-item').forEach(item => {
            item.addEventListener('click', () => {
                item.classList.toggle('selected');
            });
        });

        // Week/Day navigation
        document.getElementById('prev-week')?.addEventListener('click', () => {
            this.navigateWeek(-1);
        });

        document.getElementById('next-week')?.addEventListener('click', () => {
            this.navigateWeek(1);
        });

        document.getElementById('prev-day')?.addEventListener('click', () => {
            this.navigateDay(-1);
        });

        document.getElementById('next-day')?.addEventListener('click', () => {
            this.navigateDay(1);
        });

        // Enhanced Timer Events
        document.getElementById('timer-start').addEventListener('click', () => {
            this.startTimer();
        });

        document.getElementById('timer-pause').addEventListener('click', () => {
            this.pauseTimer();
        });

        document.getElementById('timer-reset').addEventListener('click', () => {
            this.resetTimer();
        });

        document.getElementById('timer-skip').addEventListener('click', () => {
            this.skipTimer();
        });

        // Mode selector buttons
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!this.timer.isRunning) {
                    this.switchTimerMode(btn.dataset.mode);
                }
            });
        });

        // Settings inputs
        document.getElementById('work-duration').addEventListener('change', (e) => {
            this.timer.settings.workDuration = parseInt(e.target.value);
            if (this.timer.currentMode === 'work' && !this.timer.isRunning) {
                this.updateTimerDisplay();
            }
            this.saveTimerSettings();
        });

        document.getElementById('short-break-duration').addEventListener('change', (e) => {
            this.timer.settings.shortBreakDuration = parseInt(e.target.value);
            if (this.timer.currentMode === 'short-break' && !this.timer.isRunning) {
                this.updateTimerDisplay();
            }
            this.saveTimerSettings();
        });

        document.getElementById('long-break-duration').addEventListener('change', (e) => {
            this.timer.settings.longBreakDuration = parseInt(e.target.value);
            if (this.timer.currentMode === 'long-break' && !this.timer.isRunning) {
                this.updateTimerDisplay();
            }
            this.saveTimerSettings();
        });

        document.getElementById('sessions-until-long-break').addEventListener('change', (e) => {
            this.timer.settings.sessionsUntilLongBreak = parseInt(e.target.value);
            this.saveTimerSettings();
        });

        document.getElementById('auto-start-breaks').addEventListener('change', (e) => {
            this.timer.settings.autoStartBreaks = e.target.checked;
            this.saveTimerSettings();
        });

        document.getElementById('sound-notifications').addEventListener('change', (e) => {
            this.timer.settings.soundNotifications = e.target.checked;
            this.saveTimerSettings();
        });

        // Ambient sound setting
        document.getElementById('ambient-sound').addEventListener('change', (e) => {
            this.timer.settings.ambientSound = e.target.value;
            this.updateAmbientSound();
            this.saveTimerSettings();
        });

        // Focus reminders setting
        document.getElementById('focus-reminders').addEventListener('change', (e) => {
            this.timer.settings.focusReminders = e.target.checked;
            this.saveTimerSettings();
        });

        // Timer preset buttons
        document.querySelectorAll('.preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.applyPreset(btn.dataset.preset);
            });
        });

        // Focus mode controls
        document.getElementById('focus-mode-btn').addEventListener('click', () => {
            this.enterFocusMode();
        });

        document.getElementById('focus-exit').addEventListener('click', () => {
            this.exitFocusMode();
        });

        document.getElementById('focus-pause').addEventListener('click', () => {
            if (this.timer.isRunning) {
                this.pauseTimer();
            } else {
                this.startTimer();
            }
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (this.timer.focusMode) {
                if (e.code === 'Space') {
                    e.preventDefault();
                    if (this.timer.isRunning) {
                        this.pauseTimer();
                    } else {
                        this.startTimer();
                    }
                } else if (e.code === 'Escape') {
                    e.preventDefault();
                    this.exitFocusMode();
                }
            } else if (!document.activeElement.matches('input, textarea, select')) {
                if (e.code === 'Space') {
                    e.preventDefault();
                    if (this.timer.isRunning) {
                        this.pauseTimer();
                    } else {
                        this.startTimer();
                    }
                } else if (e.code === 'KeyF') {
                    e.preventDefault();
                    this.enterFocusMode();
                } else if (e.code === 'KeyR') {
                    e.preventDefault();
                    this.resetTimer();
                }
            }
        });

        // Schedule
        document.getElementById('time-range').addEventListener('change', (e) => {
            this.updateSchedule(e.target.value);
        });

        // Mobile navigation
        document.getElementById('mobile-nav-toggle').addEventListener('click', () => {
            this.toggleMobileNav();
        });

        // Export - Direct generation without modal
        document.getElementById('export-btn').addEventListener('click', () => {
            this.generateReport();
        });

        // Reset
        document.getElementById('reset-btn').addEventListener('click', () => {
            this.showModal('reset-modal');
        });

        document.getElementById('confirm-reset').addEventListener('click', () => {
            this.resetEverything();
        });

        document.getElementById('cancel-reset').addEventListener('click', () => {
            this.closeModal('reset-modal');
        });

        // Reset modal helper buttons
        document.getElementById('select-all-reset').addEventListener('click', () => {
            document.querySelectorAll('#reset-modal input[type="checkbox"]').forEach(cb => {
                cb.checked = true;
            });
            this.updateResetButton();
        });

        document.getElementById('select-none-reset').addEventListener('click', () => {
            document.querySelectorAll('#reset-modal input[type="checkbox"]').forEach(cb => {
                cb.checked = false;
            });
            this.updateResetButton();
        });

        // Update reset button state when checkboxes change
        document.querySelectorAll('#reset-modal input[type="checkbox"]').forEach(cb => {
            cb.addEventListener('change', () => {
                this.updateResetButton();
            });
        });

        // Backup before reset
        document.getElementById('backup-before-reset').addEventListener('click', () => {
            this.generateReport();
        });
    }

    checkFirstVisit() {
        // Always show welcome screen if user hasn't completed it
        const hasVisited = localStorage.getItem('taskmaster-visited');
        if (!hasVisited) {
            document.getElementById('welcome-screen').classList.remove('hidden');
        }

        // For development/testing: uncomment next line to always show welcome
        // document.getElementById('welcome-screen').classList.remove('hidden');
    }

    nextWelcomeStep() {
        if (this.currentStep < 4) {
            this.currentStep++;
            this.updateWelcomeStep();
        }
    }

    prevWelcomeStep() {
        if (this.currentStep > 1) {
            this.currentStep--;
            this.updateWelcomeStep();
        }
    }

    updateWelcomeStep() {
        document.querySelectorAll('.welcome-step').forEach(step => {
            step.classList.remove('active');
        });

        document.getElementById(`step-${this.currentStep}`).classList.add('active');

        const prevBtn = document.getElementById('welcome-prev');
        const nextBtn = document.getElementById('welcome-next');
        const finishBtn = document.getElementById('welcome-finish');

        prevBtn.classList.toggle('hidden', this.currentStep === 1);
        nextBtn.classList.toggle('hidden', this.currentStep === 4);
        finishBtn.classList.toggle('hidden', this.currentStep !== 4);
    }

    finishWelcome() {
        document.getElementById('welcome-screen').classList.add('hidden');
        localStorage.setItem('taskmaster-visited', 'true');
    }

    switchView(viewName) {
        // Update navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-view="${viewName}"]`).classList.add('active');

        // Update panels
        document.querySelectorAll('.view-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        document.getElementById(`${viewName}-panel`).classList.add('active');

        this.currentView = viewName;

        // Initialize view-specific content
        if (viewName === 'stats') {
            this.updateDashboard(); // Ensure charts state is updated
            // Delay chart initialization to ensure DOM is ready
            setTimeout(() => {
                this.initializeCharts();
            }, 100);
        }
    }

    showWeekSetupModal() {
        // Set default dates
        const today = new Date();
        const startDate = new Date(today.getTime() + 24 * 60 * 60 * 1000); // Tomorrow
        const endDate = new Date(today.getTime() + 28 * 24 * 60 * 60 * 1000); // 4 weeks later

        document.getElementById('start-date').value = startDate.toISOString().split('T')[0];
        document.getElementById('end-date').value = endDate.toISOString().split('T')[0];

        this.showModal('week-setup-modal');
    }

    processWeekSetup() {
        const startDate = new Date(document.getElementById('start-date').value);
        const endDate = new Date(document.getElementById('end-date').value);
        const weeksCount = parseInt(document.getElementById('weeks-count').value);
        const activeDays = Array.from(document.querySelectorAll('.weekday-item.selected'))
            .map(item => parseInt(item.dataset.day));

        if (!startDate || !endDate || weeksCount < 1) {
            // Show inline validation error
            const errorDiv = document.getElementById('week-setup-error') || document.createElement('div');
            errorDiv.id = 'week-setup-error';
            errorDiv.style.cssText = 'color: var(--warning); text-align: center; margin-top: 1rem; font-weight: 500;';
            errorDiv.textContent = 'Please fill in all required fields';
            document.querySelector('#week-setup-modal .modal-content').appendChild(errorDiv);
            setTimeout(() => errorDiv.remove(), 3000);
            return;
        }

        // Store dates as local yyyy-mm-dd strings to avoid timezone issues
        const formatLocalDate = (date) => {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        };

        this.data.weekSetup = {
            startDate: formatLocalDate(startDate),
            endDate: formatLocalDate(endDate),
            weeksCount,
            activeDays
        };

        this.saveData();
        this.showWeekContent();
        this.showDayContent();
        this.closeModal('week-setup-modal');
        this.updateDashboard();
    }

    showWeekContent() {
        if (!this.data.weekSetup) return;

        document.getElementById('week-setup-prompt').classList.add('hidden');
        document.getElementById('week-content').classList.remove('hidden');

        this.generateWeekSelector();
        this.updateWeekDisplay();
    }

    showDayContent() {
        if (!this.data.weekSetup) return;

        document.getElementById('day-setup-prompt').classList.add('hidden');
        document.getElementById('day-content').classList.remove('hidden');

        this.generateDaySelector();
        this.updateDayDisplay();
    }

    generateWeekSelector() {
        const selector = document.getElementById('week-selector');
        selector.innerHTML = '';

        const startDate = new Date(this.data.weekSetup.startDate + 'T00:00:00');

        for (let i = 0; i < this.data.weekSetup.weeksCount; i++) {
            const weekStart = new Date(startDate);
            weekStart.setDate(startDate.getDate() + (i * 7));
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);

            const option = document.createElement('option');
            option.value = i;
            option.textContent = `Week ${i + 1}: ${this.formatDate(weekStart)} - ${this.formatDate(weekEnd)}`;
            selector.appendChild(option);
        }

        selector.addEventListener('change', (e) => {
            this.currentWeek = parseInt(e.target.value);
            this.updateWeekDisplay();
        });
    }

    generateDaySelector() {
        const selector = document.getElementById('day-selector');
        selector.innerHTML = '';

        const startDate = new Date(this.data.weekSetup.startDate + 'T00:00:00');
        const totalDays = this.data.weekSetup.weeksCount * 7;

        for (let i = 0; i < totalDays; i++) {
            const date = new Date(startDate);
            date.setDate(startDate.getDate() + i);

            const option = document.createElement('option');
            option.value = i;
            option.textContent = `Day ${i + 1}: ${this.formatDate(date)}`;
            selector.appendChild(option);
        }

        selector.addEventListener('change', (e) => {
            this.currentDay = parseInt(e.target.value);
            this.updateDayDisplay();
        });
    }

    updateWeekDisplay() {
        if (!this.data.weekSetup) return;

        const startDate = new Date(this.data.weekSetup.startDate + 'T00:00:00');
        const weekStart = new Date(startDate);
        weekStart.setDate(startDate.getDate() + (this.currentWeek * 7));
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);

        document.getElementById('week-title').textContent = `Week ${this.currentWeek + 1}`;
        document.getElementById('week-dates').textContent =
            `${this.formatDate(weekStart)} - ${this.formatDate(weekEnd)}`;

        this.displayWeeklyTargets();
    }

    updateDayDisplay() {
        if (!this.data.weekSetup) return;

        const startDate = new Date(this.data.weekSetup.startDate + 'T00:00:00');
        const date = new Date(startDate);
        date.setDate(startDate.getDate() + this.currentDay);

        document.getElementById('day-title').textContent = `Day ${this.currentDay + 1}`;
        document.getElementById('day-date').textContent = this.formatDate(date);

        this.displayDailyTasks();
    }

    navigateWeek(direction) {
        if (!this.data.weekSetup) return;

        const newWeek = this.currentWeek + direction;
        if (newWeek >= 0 && newWeek < this.data.weekSetup.weeksCount) {
            this.currentWeek = newWeek;
            document.getElementById('week-selector').value = this.currentWeek;
            this.updateWeekDisplay();
        }
    }

    navigateDay(direction) {
        if (!this.data.weekSetup) return;

        const totalDays = this.data.weekSetup.weeksCount * 7;
        const newDay = this.currentDay + direction;
        if (newDay >= 0 && newDay < totalDays) {
            this.currentDay = newDay;
            document.getElementById('day-selector').value = this.currentDay;
            this.updateDayDisplay();
        }
    }

    setupSchedule() {
        // Set dropdown to default and sync with schedule
        document.getElementById('time-range').value = '10-25';
        this.updateSchedule('10-25'); // Default: Extended Day (10 AM - 1 AM Next Day)
    }

    updateSchedule(range) {
        const [startHour, endHour] = range.split('-').map(h => parseInt(h));
        const container = document.getElementById('time-slots-container');
        container.innerHTML = '';

        for (let hour = startHour; hour < endHour; hour++) {
            const slot = document.createElement('div');
            slot.className = 'time-slot';

            const actualHour = hour >= 24 ? hour - 24 : hour;
            const nextDay = hour >= 24 ? ' (+1)' : '';

            slot.innerHTML = `
                <div class="time-label">${this.formatTime(actualHour)}${nextDay}</div>
                <div class="time-content" onclick="this.textContent = this.textContent === 'Click to add task' ? 'Task added!' : 'Click to add task'">
                    Click to add task
                </div>
            `;

            container.appendChild(slot);
        }
    }

    formatTime(hour) {
        if (hour === 0) return '12:00 AM';
        if (hour < 12) return `${hour}:00 AM`;
        if (hour === 12) return '12:00 PM';
        return `${hour - 12}:00 PM`;
    }

    formatDate(date) {
        return date.toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
        });
    }

    // Enhanced Timer Methods
    startTimer() {
        this.timer.isRunning = true;
        this.timer.isPaused = false;
        this.timer.lastMinuteWarning = false;

        // Update UI
        document.getElementById('timer-start').classList.add('hidden');
        document.getElementById('timer-pause').classList.remove('hidden');
        document.getElementById('timer-circle').classList.add('running');
        document.getElementById('timer-background').classList.add('active');

        // Start ambient sound if enabled
        this.updateAmbientSound();

        this.timer.interval = setInterval(() => {
            this.timer.seconds--;
            this.updateTimerDisplay();
            this.updateProgress();

            // Last minute warning
            if (this.timer.seconds <= 60 && !this.timer.lastMinuteWarning && this.timer.currentMode === 'work') {
                this.timer.lastMinuteWarning = true;
                document.getElementById('timer-display').classList.add('last-minute');
                if (this.timer.focusMode) {
                    document.getElementById('focus-timer-display').classList.add('last-minute');
                }
                if (this.timer.settings.focusReminders) {
                    this.showNotification('⏰ One minute remaining! Stay focused!', 'warning');
                }
            }

            if (this.timer.seconds <= 0) {
                this.completeTimer();
            }
        }, 1000);
    }

    pauseTimer() {
        this.timer.isRunning = false;
        this.timer.isPaused = true;

        clearInterval(this.timer.interval);
        document.getElementById('timer-start').classList.remove('hidden');
        document.getElementById('timer-pause').classList.add('hidden');
        document.getElementById('timer-circle').classList.remove('running');
        document.getElementById('timer-background').classList.remove('active');

        // Stop ambient sound
        if (this.timer.ambientAudio) {
            this.timer.ambientAudio.stop();
            this.timer.ambientAudio = null;
        }

        // Update focus mode controls
        if (this.timer.focusMode) {
            document.getElementById('focus-pause').innerHTML = '<i class="fas fa-play"></i> Resume';
        }
    }

    resetTimer() {
        clearInterval(this.timer.interval);
        this.timer.isRunning = false;
        this.timer.isPaused = false;
        this.timer.lastMinuteWarning = false;

        this.setTimerForCurrentMode();
        this.updateTimerDisplay();
        this.updateProgress();

        // Reset UI states
        document.getElementById('timer-start').classList.remove('hidden');
        document.getElementById('timer-pause').classList.add('hidden');
        document.getElementById('timer-circle').classList.remove('running');
        document.getElementById('timer-background').classList.remove('active');
        document.getElementById('timer-display').classList.remove('counting', 'last-minute');

        // Stop ambient sound
        if (this.timer.ambientAudio) {
            this.timer.ambientAudio.stop();
            this.timer.ambientAudio = null;
        }

        // Update focus mode controls
        if (this.timer.focusMode) {
            document.getElementById('focus-pause').innerHTML = '<i class="fas fa-play"></i> Start';
            document.getElementById('focus-timer-display').classList.remove('last-minute');
        }

        document.querySelector('#timer-start').innerHTML = '<i class="fas fa-play"></i> Start Session';
    }

    skipTimer() {
        if (this.timer.isRunning) {
            clearInterval(this.timer.interval);
        }
        this.completeTimer();
    }

    setTimerForCurrentMode() {
        let minutes;
        switch (this.timer.currentMode) {
            case 'work':
                minutes = this.timer.settings.workDuration;
                break;
            case 'short-break':
                minutes = this.timer.settings.shortBreakDuration;
                break;
            case 'long-break':
                minutes = this.timer.settings.longBreakDuration;
                break;
        }
        this.timer.seconds = minutes * 60;
        this.timer.totalSeconds = minutes * 60;
    }

    switchTimerMode(mode) {
        if (this.timer.isRunning) return;

        this.timer.currentMode = mode;
        this.setTimerForCurrentMode();
        this.updateTimerDisplay();
        this.updateModeUI();
        this.updateProgress();
    }

    updateModeUI() {
        // Update mode buttons
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-mode="${this.timer.currentMode}"]`).classList.add('active');

        // Update timer circle class
        const circle = document.getElementById('timer-circle');
        circle.className = `timer-circle ${this.timer.currentMode}`;

        // Update mode label
        const labels = {
            'work': 'WORK SESSION',
            'short-break': 'SHORT BREAK',
            'long-break': 'LONG BREAK'
        };
        document.getElementById('timer-mode-label').textContent = labels[this.timer.currentMode];

        // Update start button text
        const startTexts = {
            'work': 'Start Work',
            'short-break': 'Start Break',
            'long-break': 'Start Break'
        };
        document.querySelector('#timer-start').innerHTML = `<i class="fas fa-play"></i> ${startTexts[this.timer.currentMode]}`;
    }

    updateTimerDisplay() {
        const minutes = Math.floor(this.timer.seconds / 60);
        const seconds = this.timer.seconds % 60;
        const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;

        document.getElementById('timer-display').textContent = timeStr;

        // Update focus mode display if active
        if (this.timer.focusMode) {
            document.getElementById('focus-timer-display').textContent = timeStr;
        }

        // Add counting animation class
        if (this.timer.isRunning) {
            document.getElementById('timer-display').classList.add('counting');
        } else {
            document.getElementById('timer-display').classList.remove('counting', 'last-minute');
        }
    }

    updateProgress() {
        const progress = ((this.timer.totalSeconds - this.timer.seconds) / this.timer.totalSeconds) * 100;
        const progressDeg = (progress / 100) * 360;

        document.getElementById('progress-fill').style.width = progress + '%';
        document.getElementById('timer-circle').style.setProperty('--progress', progressDeg + 'deg');
    }

    completeTimer() {
        clearInterval(this.timer.interval);
        this.timer.isRunning = false;
        this.timer.isPaused = false;

        const wasWorkSession = this.timer.currentMode === 'work';

        if (wasWorkSession) {
            // Completed a work session
            this.timer.completedSessions++;
            this.timer.sessionCount++;
            this.data.pomodoroSessions++;
            this.data.focusTime += this.timer.settings.workDuration;

            // Track daily focus time
            this.updateDailyStats('focus', this.timer.settings.workDuration);

            // Show completion notification
            this.showNotification('🍅 Work session completed! Great job!', 'success');

            // Auto-transition to break
            if (this.timer.settings.autoStartBreaks) {
                setTimeout(() => {
                    this.autoTransitionToBreak();
                }, 2000);
            } else {
                this.autoTransitionToBreak();
            }
        } else {
            // Completed a break
            this.showNotification('⏰ Break finished! Ready to focus?', 'info');
            this.switchTimerMode('work');
        }

        // Play notification sound
        if (this.timer.settings.soundNotifications) {
            this.playNotificationSound();
        }

        this.updateTimerStats();
        this.saveData();
        this.updateDashboard();

        // Refresh charts if stats panel is active
        if (this.currentView === 'stats') {
            this.refreshCharts();
        }

        // Reset UI
        document.getElementById('timer-start').classList.remove('hidden');
        document.getElementById('timer-pause').classList.add('hidden');
    }

    autoTransitionToBreak() {
        // Determine break type based on session count
        const shouldTakeLongBreak = (this.timer.sessionCount % this.timer.settings.sessionsUntilLongBreak === 0);
        const breakMode = shouldTakeLongBreak ? 'long-break' : 'short-break';

        this.switchTimerMode(breakMode);

        // Auto-start if enabled
        if (this.timer.settings.autoStartBreaks) {
            setTimeout(() => {
                this.startTimer();
            }, 1000);
        }
    }

    updateTimerStats() {
        const today = this.getLocalDateString();
        const todayStats = this.data.dailyStats[today] || { focusMinutes: 0 };

        document.getElementById('sessions-today').textContent = this.timer.completedSessions;
        document.getElementById('current-streak').textContent = this.timer.streak;
        document.getElementById('total-focus-time').textContent =
            Math.floor(todayStats.focusMinutes / 60) + 'h ' + (todayStats.focusMinutes % 60) + 'm';
        document.getElementById('current-session').textContent =
            `${(this.timer.sessionCount % this.timer.settings.sessionsUntilLongBreak) + 1}/${this.timer.settings.sessionsUntilLongBreak}`;
    }

    showNotification(message, type = 'info') {
        const banner = document.getElementById('notification-banner');
        const content = document.getElementById('notification-content');

        content.textContent = message;
        banner.className = `notification-banner ${type} show`;

        setTimeout(() => {
            banner.classList.remove('show');
        }, 4000);
    }

    playNotificationSound() {
        // Create a simple beep sound using Web Audio API
        try {
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
            oscillator.type = 'sine';

            gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 0.5);
        } catch (error) {
            console.log('Audio notification not supported');
        }
    }

    loadTimerSettings() {
        const savedSettings = localStorage.getItem('taskmaster-timer-settings');
        if (savedSettings) {
            const settings = JSON.parse(savedSettings);
            this.timer.settings = { ...this.timer.settings, ...settings };

            // Update UI with saved settings
            document.getElementById('work-duration').value = this.timer.settings.workDuration;
            document.getElementById('short-break-duration').value = this.timer.settings.shortBreakDuration;
            document.getElementById('long-break-duration').value = this.timer.settings.longBreakDuration;
            document.getElementById('sessions-until-long-break').value = this.timer.settings.sessionsUntilLongBreak;
            document.getElementById('auto-start-breaks').checked = this.timer.settings.autoStartBreaks;
            document.getElementById('sound-notifications').checked = this.timer.settings.soundNotifications;
            document.getElementById('ambient-sound').value = this.timer.settings.ambientSound || 'none';
            document.getElementById('focus-reminders').checked = this.timer.settings.focusReminders;
        }

        // Initialize preset UI
        document.querySelector(`[data-preset="${this.timer.currentPreset}"]`)?.classList.add('active');

        this.setTimerForCurrentMode();
        this.updateTimerDisplay();
        this.updateModeUI();
        this.updateProgress();
    }

    saveTimerSettings() {
        localStorage.setItem('taskmaster-timer-settings', JSON.stringify(this.timer.settings));
    }

    // Timer Preset Management
    applyPreset(presetName) {
        if (!this.timer.isRunning) {
            const preset = this.timer.presets[presetName];
            if (preset) {
                this.timer.currentPreset = presetName;
                this.timer.settings.workDuration = preset.work;
                this.timer.settings.shortBreakDuration = preset.shortBreak;
                this.timer.settings.longBreakDuration = preset.longBreak;
                this.timer.settings.sessionsUntilLongBreak = preset.sessions;

                // Update UI inputs
                document.getElementById('work-duration').value = preset.work;
                document.getElementById('short-break-duration').value = preset.shortBreak;
                document.getElementById('long-break-duration').value = preset.longBreak;
                document.getElementById('sessions-until-long-break').value = preset.sessions;

                // Update preset buttons
                document.querySelectorAll('.preset-btn').forEach(btn => {
                    btn.classList.remove('active');
                });
                document.querySelector(`[data-preset="${presetName}"]`).classList.add('active');

                // Reset timer with new duration
                this.setTimerForCurrentMode();
                this.updateTimerDisplay();
                this.updateProgress();

                this.saveTimerSettings();
                this.showNotification(`🔄 Applied ${presetName} preset`, 'success');
            }
        }
    }

    // Focus Mode Management
    enterFocusMode() {
        this.timer.focusMode = true;
        document.getElementById('focus-mode-overlay').classList.add('active');
        document.body.style.overflow = 'hidden';

        // Sync focus mode display
        this.updateTimerDisplay();

        // Update focus controls
        const focusPauseBtn = document.getElementById('focus-pause');
        if (this.timer.isRunning) {
            focusPauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
        } else {
            focusPauseBtn.innerHTML = '<i class="fas fa-play"></i> Resume';
        }

        this.showNotification('🎯 Entered focus mode - minimize distractions!', 'info');
    }

    exitFocusMode() {
        this.timer.focusMode = false;
        document.getElementById('focus-mode-overlay').classList.remove('active');
        document.body.style.overflow = '';
    }

    // Ambient Sound Management
    updateAmbientSound() {
        // Stop current ambient sound
        if (this.timer.ambientAudio) {
            this.timer.ambientAudio.pause();
            this.timer.ambientAudio = null;
        }

        // Start new ambient sound if running and not 'none'
        if (this.timer.isRunning && this.timer.settings.ambientSound !== 'none') {
            this.startAmbientSound(this.timer.settings.ambientSound);
        }
    }

    startAmbientSound(soundType) {
        // Create artificial ambient sound using Web Audio API
        try {
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);

            // Different sound profiles
            switch (soundType) {
                case 'rain':
                    this.createWhiteNoise(audioContext, gainNode, 0.1);
                    break;
                case 'forest':
                    this.createNatureSound(audioContext, gainNode, 0.08);
                    break;
                case 'ocean':
                    this.createOceanSound(audioContext, gainNode, 0.12);
                    break;
                case 'cafe':
                    this.createCafeSound(audioContext, gainNode, 0.06);
                    break;
            }
        } catch (error) {
            console.log('Ambient sound not supported:', error);
        }
    }

    createWhiteNoise(audioContext, gainNode, volume) {
        const bufferSize = 4096;
        const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
        const output = noiseBuffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }

        const whiteNoise = audioContext.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        whiteNoise.loop = true;
        whiteNoise.connect(gainNode);
        gainNode.gain.value = volume;
        whiteNoise.start();

        this.timer.ambientAudio = whiteNoise;
    }

    createNatureSound(audioContext, gainNode, volume) {
        // Create a more complex nature-like sound
        this.createWhiteNoise(audioContext, gainNode, volume * 0.7);
    }

    createOceanSound(audioContext, gainNode, volume) {
        // Create a wave-like sound
        this.createWhiteNoise(audioContext, gainNode, volume * 0.8);
    }

    createCafeSound(audioContext, gainNode, volume) {
        // Create a subtle background noise
        this.createWhiteNoise(audioContext, gainNode, volume * 0.5);
    }

    updateDashboard() {
        // Calculate today's completed tasks
        const today = this.getLocalDateString();
        const todayCompleted = this.data.dailyStats[today] ? this.data.dailyStats[today].completed : 0;
        const todayTotal = this.data.dailyStats[today] ? this.data.dailyStats[today].tasks : 0;

        const stats = {
            'total-tasks': this.data.tasks.length,
            'completion-rate': this.data.tasks.length > 0 ?
                Math.round((this.data.completedTasks / this.data.tasks.length) * 100) + '%' : '0%',
            'focus-time': Math.floor(this.data.focusTime / 60) + 'h ' + (this.data.focusTime % 60) + 'm',
            'streak-days': this.data.streak,
            'productivity-score': this.calculateProductivityScore() + '%'
        };

        Object.entries(stats).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        });

        // Update subtext elements
        document.getElementById('completed-today').textContent = `COMPLETED ${todayCompleted}-${todayTotal} today`;
        document.getElementById('focus-sessions').textContent = `${this.data.pomodoroSessions}-${this.data.pomodoroSessions} sessions`;

        // Show/hide charts based on actual data existence
        const hasStatsData = this.hasActualStatsData();

        if (hasStatsData) {
            document.getElementById('stats-empty-state').classList.add('hidden');
            document.getElementById('charts-container').classList.remove('hidden');
        } else {
            document.getElementById('stats-empty-state').classList.remove('hidden');
            document.getElementById('charts-container').classList.add('hidden');
        }
    }

    hasActualStatsData() {
        // Check if we have any actual daily stats data
        const hasDailyData = Object.keys(this.data.dailyStats).some(date => {
            const stats = this.data.dailyStats[date];
            return stats.completed > 0 || stats.focusMinutes > 0;
        });

        // Check if we have any actual weekly stats data  
        const hasWeeklyData = Object.keys(this.data.weeklyStats).some(week => {
            const stats = this.data.weeklyStats[week];
            return stats.completed > 0 || stats.focusMinutes > 0;
        });

        // Check if we have basic data
        const hasBasicData = this.data.pomodoroSessions > 0 || this.data.completedTasks > 0;

        return hasDailyData || hasWeeklyData || hasBasicData;
    }

    calculateProductivityScore() {
        if (this.data.tasks.length === 0) return 0;
        return Math.round((this.data.completedTasks / this.data.tasks.length) * 100);
    }

    initializeCharts() {
        // Only initialize if we have actual stats data and charts container is visible
        if (!this.hasActualStatsData() || document.getElementById('charts-container').classList.contains('hidden')) {
            return;
        }

        // Generate charts based on actual stats
        this.createDailyChart();
        this.createWeeklyChart();
        this.createTrendsChart();
        this.createProductivityChart();
    }

    createDailyChart() {
        const ctx = document.getElementById('daily-chart')?.getContext('2d');
        if (!ctx || this.charts.daily) return;

        const labels = this.getDailyLabels();
        const data = this.generateDailyData();

        this.charts.daily = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Tasks Completed',
                    data: data,
                    borderColor: 'rgb(33, 150, 243)',
                    backgroundColor: 'rgba(33, 150, 243, 0.1)',
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            stepSize: 1
                        }
                    }
                }
            }
        });
    }

    createWeeklyChart() {
        const ctx = document.getElementById('weekly-chart')?.getContext('2d');
        if (!ctx || this.charts.weekly) return;

        this.charts.weekly = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
                datasets: [{
                    label: 'Focus Hours',
                    data: this.generateWeeklyData(),
                    backgroundColor: ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }

    createTrendsChart() {
        const ctx = document.getElementById('trends-chart')?.getContext('2d');
        if (!ctx || this.charts.trends) return;

        this.charts.trends = new Chart(ctx, {
            type: 'line',
            data: {
                labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
                datasets: [{
                    label: 'Productivity Trend',
                    data: this.generateTrendData(),
                    borderColor: 'rgb(76, 175, 80)',
                    backgroundColor: 'rgba(76, 175, 80, 0.1)',
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false
            }
        });
    }

    createProductivityChart() {
        const ctx = document.getElementById('productivity-chart')?.getContext('2d');
        if (!ctx || this.charts.productivity) return;

        const score = this.calculateProductivityScore();
        this.charts.productivity = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Completed', 'Remaining'],
                datasets: [{
                    data: [score, 100 - score],
                    backgroundColor: ['#4CAF50', '#E0E0E0']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '70%'
            }
        });
    }

    generateDailyData() {
        // Generate data for the last 7 days based on actual activity
        const data = [];
        const today = new Date();

        for (let i = 6; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(today.getDate() - i);
            const dateKey = this.getLocalDateString(date);

            const dayStats = this.data.dailyStats[dateKey];
            data.push(dayStats ? dayStats.completed : 0);
        }

        return data;
    }

    generateWeeklyData() {
        // Generate focus time data for configured weeks
        const data = [];
        const weeksCount = this.data.weekSetup ? this.data.weekSetup.weeksCount : 4;

        for (let i = 0; i < Math.min(weeksCount, 4); i++) {
            const weekKey = `week-${i}`;
            const weekStats = this.data.weeklyStats[weekKey];
            data.push(weekStats ? Math.round(weekStats.focusMinutes / 60 * 10) / 10 : 0);
        }

        // Fill remaining slots with 0 if less than 4 weeks
        while (data.length < 4) {
            data.push(0);
        }

        return data;
    }

    generateTrendData() {
        // Generate productivity trend for configured weeks
        const data = [];
        const weeksCount = this.data.weekSetup ? this.data.weekSetup.weeksCount : 4;

        for (let i = 0; i < Math.min(weeksCount, 4); i++) {
            const weekKey = `week-${i}`;
            const weekStats = this.data.weeklyStats[weekKey];

            if (weekStats && weekStats.tasks > 0) {
                const weekScore = Math.round((weekStats.completed / weekStats.tasks) * 100);
                data.push(weekScore);
            } else {
                data.push(0);
            }
        }

        // Fill remaining slots with 0 if less than 4 weeks
        while (data.length < 4) {
            data.push(0);
        }

        return data;
    }

    getDailyLabels() {
        // Generate labels for the last 7 days
        const labels = [];
        const today = new Date();

        for (let i = 6; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(today.getDate() - i);
            labels.push(date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
        }

        return labels;
    }

    // Helper function to get local date string
    getLocalDateString(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    // Enhanced Reset Functionality
    updateResetButton() {
        const anyChecked = Array.from(document.querySelectorAll('#reset-modal input[type="checkbox"]'))
            .some(cb => cb.checked);
        const confirmBtn = document.getElementById('confirm-reset');
        confirmBtn.disabled = !anyChecked;
        confirmBtn.style.opacity = anyChecked ? '1' : '0.5';
    }

    resetEverything() {
        const resetTasks = document.getElementById('reset-tasks').checked;
        const resetStats = document.getElementById('reset-stats').checked;
        const resetSchedule = document.getElementById('reset-schedule').checked;
        const resetSettings = document.getElementById('reset-settings').checked;

        let resetItems = [];

        if (resetTasks) {
            this.data.tasks = [];
            this.data.weeklyTargets = {};
            this.data.dailyTasks = {};
            resetItems.push('Tasks & Targets');
        }

        if (resetStats) {
            this.data.completedTasks = 0;
            this.data.focusTime = 0;
            this.data.pomodoroSessions = 0;
            this.data.streak = 0;
            this.data.dailyStats = {};
            this.data.weeklyStats = {};
            this.timer.completedSessions = 0;
            this.timer.sessionCount = 0;
            this.timer.streak = 0;
            resetItems.push('Statistics & Progress');
        }

        if (resetSchedule) {
            this.data.weekSetup = null;
            this.currentWeek = 0;
            this.currentDay = 0;
            document.getElementById('week-setup-prompt').classList.remove('hidden');
            document.getElementById('week-content').classList.add('hidden');
            document.getElementById('day-setup-prompt').classList.remove('hidden');
            document.getElementById('day-content').classList.add('hidden');
            resetItems.push('Week Setup');
        }

        if (resetSettings) {
            localStorage.removeItem('taskmaster-theme');
            localStorage.removeItem('taskmaster-visited');
            localStorage.removeItem('taskmaster-timer-settings');
            document.body.setAttribute('data-theme', 'light');
            document.querySelector('#theme-toggle i').className = 'fas fa-moon';
            // Reset timer to defaults
            this.timer.settings = {
                workDuration: 25,
                shortBreakDuration: 5,
                longBreakDuration: 15,
                sessionsUntilLongBreak: 4,
                autoStartBreaks: true,
                soundNotifications: true
            };
            this.loadTimerSettings();
            resetItems.push('Settings & Preferences');
        }

        this.saveData();
        this.updateDashboard();
        this.updateTimerStats();
        this.closeModal('reset-modal');

        // Show success message
        this.showNotification(`✅ Successfully reset: ${resetItems.join(', ')}`, 'success');
    }

    // Generate and download report
    generateReport() {
        const reportData = {
            generatedAt: new Date().toISOString(),
            summary: {
                totalTasks: this.data.tasks.length,
                completedTasks: this.data.completedTasks,
                completionRate: this.data.tasks.length > 0 ? Math.round((this.data.completedTasks / this.data.tasks.length) * 100) : 0,
                totalFocusTime: this.data.focusTime,
                pomodoroSessions: this.data.pomodoroSessions,
                currentStreak: this.data.streak,
                productivityScore: this.calculateProductivityScore()
            },
            weekSetup: this.data.weekSetup,
            dailyStats: this.data.dailyStats,
            weeklyStats: this.data.weeklyStats,
            weeklyTargets: this.data.weeklyTargets,
            dailyTasks: this.data.dailyTasks,
            timerSettings: this.timer.settings
        };

        const jsonStr = JSON.stringify(reportData, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `taskmaster-report-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        this.showNotification('📥 Report downloaded successfully!', 'success');
    }

    // Add weekly target function
    addWeeklyTarget() {
        document.getElementById('target-modal-title').innerHTML = '<i class="fas fa-plus"></i> Add Weekly Target';
        document.getElementById('target-title').value = '';
        document.getElementById('target-category').value = 'study';
        document.getElementById('target-priority').value = 'medium';
        document.getElementById('target-description').value = '';
        this.showModal('target-modal');
        window.currentTargetType = 'weekly';
        window.currentTargetIndex = -1;
    }

    // Add daily task function  
    addDailyTask() {
        document.getElementById('target-modal-title').innerHTML = '<i class="fas fa-plus"></i> Add Daily Task';
        document.getElementById('target-title').value = '';
        document.getElementById('target-category').value = 'study';
        document.getElementById('target-priority').value = 'medium';
        document.getElementById('target-description').value = '';
        this.showModal('target-modal');
        window.currentTargetType = 'daily';
        window.currentTargetIndex = -1;
    }

    updateDailyStats(type, value = 1) {
        const today = this.getLocalDateString();

        if (!this.data.dailyStats[today]) {
            this.data.dailyStats[today] = { tasks: 0, completed: 0, focusMinutes: 0 };
        }

        switch (type) {
            case 'task':
                this.data.dailyStats[today].tasks += value;
                break;
            case 'completed':
                this.data.dailyStats[today].completed += value;
                break;
            case 'focus':
                this.data.dailyStats[today].focusMinutes += value;
                break;
        }

        // Also update weekly stats if week setup exists
        if (this.data.weekSetup) {
            this.updateWeeklyStats(type, value);
        }
    }

    updateWeeklyStats(type, value = 1) {
        const weekKey = `week-${this.currentWeek}`;

        if (!this.data.weeklyStats[weekKey]) {
            this.data.weeklyStats[weekKey] = { tasks: 0, completed: 0, focusMinutes: 0 };
        }

        switch (type) {
            case 'task':
                this.data.weeklyStats[weekKey].tasks += value;
                break;
            case 'completed':
                this.data.weeklyStats[weekKey].completed += value;
                break;
            case 'focus':
                this.data.weeklyStats[weekKey].focusMinutes += value;
                break;
        }
    }

    refreshCharts() {
        // Destroy existing charts and recreate them with new data
        Object.values(this.charts).forEach(chart => {
            if (chart) chart.destroy();
        });
        this.charts = {};

        // Recreate charts
        setTimeout(() => {
            this.initializeCharts();
        }, 100);
    }

    displayWeeklyTargets() {
        const container = document.getElementById('weekly-targets-container');
        const weekKey = `week-${this.currentWeek}`;
        const targets = this.data.weeklyTargets[weekKey] || [];

        container.innerHTML = '';

        targets.forEach((target, index) => {
            const targetEl = document.createElement('div');
            targetEl.className = `target-item ${target.completed ? 'completed' : ''}`;
            targetEl.innerHTML = `
                <span class="target-text">${target.title}</span>
                <div class="target-actions">
                    <button class="target-btn complete" onclick="toggleTargetComplete('${weekKey}', ${index})">
                        ${target.completed ? '✓' : '○'}
                    </button>
                    <button class="target-btn delete" onclick="deleteTarget('${weekKey}', ${index})">×</button>
                </div>
            `;
            container.appendChild(targetEl);
        });

        const addButton = document.createElement('div');
        addButton.className = 'target-item add-target';
        addButton.onclick = () => this.addWeeklyTarget();
        addButton.innerHTML = '<i class="fas fa-plus"></i> Click to add weekly targets and goals';
        container.appendChild(addButton);
    }

    displayDailyTasks() {
        const container = document.getElementById('daily-tasks-container');
        const dayKey = `day-${this.currentDay}`;
        const tasks = this.data.dailyTasks[dayKey] || [];

        container.innerHTML = '';

        tasks.forEach((task, index) => {
            const taskEl = document.createElement('div');
            taskEl.className = `target-item ${task.completed ? 'completed' : ''}`;
            taskEl.innerHTML = `
                <span class="target-text">${task.title}</span>
                <div class="target-actions">
                    <button class="target-btn complete" onclick="toggleTaskComplete('${dayKey}', ${index})">
                        ${task.completed ? '✓' : '○'}
                    </button>
                    <button class="target-btn delete" onclick="deleteTask('${dayKey}', ${index})">×</button>
                </div>
            `;
            container.appendChild(taskEl);
        });

        const addButton = document.createElement('div');
        addButton.className = 'target-item add-target';
        addButton.onclick = () => this.addDailyTask();
        addButton.innerHTML = '<i class="fas fa-plus"></i> Click to add today\'s tasks';
        container.appendChild(addButton);
    }

    addWeeklyTarget() {
        this.showModal('target-modal');
        document.getElementById('target-modal-title').innerHTML = '<i class="fas fa-plus"></i> Add Weekly Target';
        this.currentTargetType = 'weekly';
    }

    addDailyTask() {
        this.showModal('target-modal');
        document.getElementById('target-modal-title').innerHTML = '<i class="fas fa-plus"></i> Add Daily Task';
        this.currentTargetType = 'daily';
    }

    generateReport() {
        // Gather comprehensive report data
        const reportData = {
            generatedAt: new Date().toLocaleString(),
            summary: {
                totalTasks: this.data.tasks.length,
                completedTasks: this.data.completedTasks,
                completionRate: this.calculateProductivityScore() + '%',
                focusTimeHours: Math.round((this.data.focusTime / 60) * 10) / 10,
                pomodoroSessions: this.data.pomodoroSessions,
                streakDays: this.data.streak
            },
            weeklyTargets: this.data.weeklyTargets,
            dailyTasks: this.data.dailyTasks,
            dailyStats: this.data.dailyStats,
            weekSetup: this.data.weekSetup
        };

        // Create downloadable JSON report
        const jsonStr = JSON.stringify(reportData, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        // Create download link
        const link = document.createElement('a');
        link.href = url;
        link.download = `TaskMaster-Report-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        // Show success message
        this.showSuccessMessage('📄 Report exported successfully!');
    }

    showSuccessMessage(message) {
        // Subtle success feedback using document title
        const originalTitle = document.title;
        document.title = message.replace(/[📄🎉✅]/g, '').trim();

        // Reset title after 2 seconds
        setTimeout(() => {
            document.title = originalTitle;
        }, 2000);
    }

    resetEverything() {
        this.showModal('reset-modal');
        // Add small delay to ensure modal is fully rendered before setting up handlers
        setTimeout(() => {
            this.setupResetOptions();
        }, 50);
    }

    setupResetOptions() {
        // Setup reset option event listeners
        const checkboxes = document.querySelectorAll('#reset-modal input[type="checkbox"]');
        const confirmBtn = document.getElementById('confirm-reset');

        // Update confirm button state
        const updateConfirmButton = () => {
            const anyChecked = Array.from(checkboxes).some(cb => cb.checked);
            confirmBtn.disabled = !anyChecked;
            confirmBtn.style.opacity = anyChecked ? '1' : '0.5';
        };

        checkboxes.forEach(cb => {
            cb.addEventListener('change', updateConfirmButton);
        });

        // Select all/none buttons
        document.getElementById('select-all-reset').onclick = () => {
            checkboxes.forEach(cb => cb.checked = true);
            updateConfirmButton();
        };

        document.getElementById('select-none-reset').onclick = () => {
            checkboxes.forEach(cb => cb.checked = false);
            updateConfirmButton();
        };

        // Backup button
        document.getElementById('backup-before-reset').onclick = () => {
            this.generateReport();
        };

        // Confirm reset
        document.getElementById('confirm-reset').onclick = () => {
            this.performReset();
        };

        updateConfirmButton();
    }

    performReset() {
        const resetTasks = document.getElementById('reset-tasks').checked;
        const resetStats = document.getElementById('reset-stats').checked;
        const resetSchedule = document.getElementById('reset-schedule').checked;
        const resetSettings = document.getElementById('reset-settings').checked;

        let resetItems = [];

        if (resetTasks) {
            this.data.tasks = [];
            this.data.completedTasks = 0;
            this.data.dailyTasks = {};
            this.data.weeklyTargets = {};
            resetItems.push('tasks & targets');
        }

        if (resetStats) {
            this.data.focusTime = 0;
            this.data.pomodoroSessions = 0;
            this.data.streak = 0;
            this.data.dailyStats = {};
            this.data.weeklyStats = {};
            resetItems.push('statistics & progress');
        }

        if (resetSchedule) {
            this.data.weekSetup = null;
            this.currentWeek = 0;
            this.currentDay = 0;
            resetItems.push('week setup');
        }

        if (resetSettings) {
            localStorage.removeItem('taskmaster-visited');
            localStorage.removeItem('taskmaster-theme');
            resetItems.push('settings & preferences');
        }

        // Save the updated data
        this.saveData();

        // Close modal and refresh
        this.closeModal('reset-modal');

        // Show success message
        const message = `✅ Reset complete! Cleared: ${resetItems.join(', ')}`;
        this.showSuccessMessage(message);

        // Refresh the app state
        setTimeout(() => {
            if (resetSettings || resetSchedule) {
                location.reload(); // Full reload needed for settings/schedule changes
            } else {
                // Partial refresh
                this.updateDashboard();
                if (this.currentView === 'stats') {
                    this.refreshCharts();
                }
                if (resetSchedule) {
                    document.getElementById('week-setup-prompt').classList.remove('hidden');
                    document.getElementById('week-content').classList.add('hidden');
                    document.getElementById('day-setup-prompt').classList.remove('hidden');
                    document.getElementById('day-content').classList.add('hidden');
                }
            }
        }, 1500);
    }

    getLocalDateString(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
}

// Global functions for onclick handlers
function addWeeklyTarget() {
    app.addWeeklyTarget();
}

function addDailyTask() {
    app.addDailyTask();
}

function toggleTargetComplete(weekKey, index) {
    app.data.weeklyTargets[weekKey][index].completed = !app.data.weeklyTargets[weekKey][index].completed;
    app.saveData();
    app.displayWeeklyTargets();
    app.updateDashboard();
}

function toggleTaskComplete(dayKey, index) {
    const wasCompleted = app.data.dailyTasks[dayKey][index].completed;
    app.data.dailyTasks[dayKey][index].completed = !wasCompleted;

    if (!wasCompleted) {
        app.data.completedTasks++;
        app.updateDailyStats('completed', 1);
    } else {
        app.data.completedTasks--;
        app.updateDailyStats('completed', -1);
    }

    app.saveData();
    app.displayDailyTasks();
    app.updateDashboard();

    // Refresh charts if stats panel is active
    if (app.currentView === 'stats') {
        app.refreshCharts();
    }
}

function deleteTarget(weekKey, index) {
    app.data.weeklyTargets[weekKey].splice(index, 1);
    app.saveData();
    app.displayWeeklyTargets();
    app.updateDashboard();
}

function deleteTask(dayKey, index) {
    if (app.data.dailyTasks[dayKey][index].completed) {
        app.data.completedTasks--;
    }
    app.data.dailyTasks[dayKey].splice(index, 1);
    app.saveData();
    app.displayDailyTasks();
    app.updateDashboard();
}

function closeTargetModal() {
    app.closeModal('target-modal');
}

function saveTarget() {
    const title = document.getElementById('target-title').value.trim();
    const category = document.getElementById('target-category').value;
    const priority = document.getElementById('target-priority').value;
    const description = document.getElementById('target-description').value.trim();

    if (!title) {
        // Show inline validation error
        const titleInput = document.getElementById('target-title');
        titleInput.style.border = '2px solid var(--warning)';
        titleInput.placeholder = 'Target title is required';
        titleInput.focus();

        // Reset styling after 3 seconds
        setTimeout(() => {
            titleInput.style.border = '';
            titleInput.placeholder = 'Enter target title...';
        }, 3000);
        return;
    }

    const target = {
        title,
        category,
        priority,
        description,
        completed: false,
        createdAt: new Date().toLocaleString()
    };

    if (app.currentTargetType === 'weekly') {
        const weekKey = `week-${app.currentWeek}`;
        if (!app.data.weeklyTargets[weekKey]) {
            app.data.weeklyTargets[weekKey] = [];
        }
        app.data.weeklyTargets[weekKey].push(target);
        app.displayWeeklyTargets();
    } else {
        const dayKey = `day-${app.currentDay}`;
        if (!app.data.dailyTasks[dayKey]) {
            app.data.dailyTasks[dayKey] = [];
        }
        app.data.dailyTasks[dayKey].push(target);
        app.data.tasks.push(target);

        // Track daily task creation
        app.updateDailyStats('task', 1);

        app.displayDailyTasks();
    }

    app.saveData();
    app.updateDashboard();
    app.closeModal('target-modal');

    // Clear form
    document.getElementById('target-title').value = '';
    document.getElementById('target-description').value = '';
}

// Load saved theme immediately
const savedTheme = localStorage.getItem('taskmaster-theme');
if (savedTheme) {
    document.body.setAttribute('data-theme', savedTheme);
}

// Initialize the app
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new TaskMasterApp();

    // Update theme toggle icon after app initialization
    if (savedTheme) {
        document.querySelector('#theme-toggle i').className = savedTheme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    }
});
