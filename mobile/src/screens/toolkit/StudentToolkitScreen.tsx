import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Share,
  Clipboard,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Calculator,
  GraduationCap,
  Award,
  Percent,
  CalendarCheck,
  Timer,
  CheckSquare,
  Hourglass,
  FileText,
  AlignLeft,
  Type,
  Sparkles,
  GitCompare,
  Binary,
  Cpu,
  Compass,
  HardDrive,
  Key,
  Palette,
  Code2,
  Cake,
  CalendarRange,
  FileCheck,
  Search,
  Star,
  RotateCcw,
  Plus,
  Trash2,
  Copy,
  Check,
  Play,
  Pause,
  X,
  ChevronRight,
  ShieldCheck,
  ArrowRight,
  Lock,
  Circle,
  Flame,
  CheckCircle2,
  Bookmark,
  Layers,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { Spacing, BorderRadius, Typography, Shadows } from '../../theme/tokens';
import { useAuth } from '../../context/AuthContext';
import { toolkitApi, type ToolkitToolMeta } from '../../services/toolkitApi';
import {
  evaluateScientificExpression,
  calculateSGPA,
  calculateCGPA,
  calculateAttendance,
  calculatePercentage,
  analyzeText,
  convertTextCase,
  cleanText,
  convertNumberBase,
  convertUniversalUnits,
  convertDataSize,
  generateSecurePassword,
  calculateAge,
  calculateDateDifference,
  convertMarksToGrade,
} from '../../utils/toolkitEngines';

interface MobileToolItem {
  id: string;
  name: string;
  category: 'calculators' | 'productivity' | 'documents' | 'programming' | 'college';
  description: string;
  icon: any;
  featured?: boolean;
  keywords: string[];
}

const MOBILE_TOOLS: MobileToolItem[] = [
  // Calculators
  { id: 'scientific-calc', name: 'Scientific Calculator', category: 'calculators', description: 'Trig, logarithms, square root, powers, deg/rad modes & calculation history tape.', icon: Calculator, keywords: ['math', 'trig', 'sin', 'cos', 'tan', 'log', 'ln', 'eval'], featured: true },
  { id: 'cgpa-calc', name: 'CGPA Calculator', category: 'calculators', description: 'Cumulative grade point average across semesters with configurable credit weightings.', icon: GraduationCap, keywords: ['cgpa', 'grades', 'semester', 'credits', 'gpa'], featured: true },
  { id: 'sgpa-calc', name: 'SGPA Calculator', category: 'calculators', description: 'Subject-wise semester GPA calculator with credit hours and grade points.', icon: Award, keywords: ['sgpa', 'semester', 'grade points', 'credits'] },
  { id: 'percentage-calc', name: 'Percentage Calculator', category: 'calculators', description: 'Percentage of numbers, % increase/decrease, marks percentage, and differences.', icon: Percent, keywords: ['percentage', 'marks', 'increase', 'discount', 'ratio'] },
  { id: 'attendance-calc', name: 'Attendance & Safe-Zone', category: 'calculators', description: 'Attendance tracker, required lectures to reach 75%/85%, and safe skippable bunks.', icon: CalendarCheck, keywords: ['attendance', 'bunk', 'safe zone', 'classes', 'lectures'], featured: true },

  // Productivity
  { id: 'pomodoro-timer', name: 'Pomodoro Focus Timer', category: 'productivity', description: '25m deep focus cycles with automated short & long breaks and session summaries.', icon: Timer, keywords: ['pomodoro', 'focus', 'timer', 'study', 'deep work'], featured: true },
  { id: 'todo-list', name: 'Academic To-Do & Tasks', category: 'productivity', description: 'Task organizer with priority flags, course tags, due dates, and completion status.', icon: CheckSquare, keywords: ['todo', 'tasks', 'homework', 'assignment', 'checklist'] },
  { id: 'exam-countdown', name: 'Exam Countdown Tracker', category: 'productivity', description: 'Days remaining countdowns for mid-terms, final exams, practicals, and tests.', icon: Hourglass, keywords: ['exam', 'countdown', 'finals', 'midterm', 'dates'] },
  { id: 'quick-notes', name: 'Quick Notes & Scratchpad', category: 'productivity', description: 'Fast auto-saving scratchpad for formulas, lecture pointers, and quick memos.', icon: FileText, keywords: ['notes', 'scratchpad', 'memo', 'lecture', 'draft'] },

  // Documents
  { id: 'word-counter', name: 'Word & Character Counter', category: 'documents', description: 'Count words, characters with/without spaces, sentences, and estimated reading time.', icon: AlignLeft, keywords: ['words', 'characters', 'count', 'essay', 'sentences'] },
  { id: 'case-converter', name: 'Text Case Converter', category: 'documents', description: 'Convert text to UPPERCASE, lowercase, Title Case, Sentence case, camelCase, snake_case.', icon: Type, keywords: ['case', 'uppercase', 'lowercase', 'titlecase', 'transform'] },
  { id: 'text-cleaner', name: 'Text Cleaner & Formatter', category: 'documents', description: 'Strip multiple spaces, blank lines, tabs, and format messy copied lecture texts.', icon: Sparkles, keywords: ['clean', 'trim', 'whitespace', 'spaces', 'formatter'] },

  // Programming
  { id: 'binary-converter', name: 'Binary & Bitwise Converter', category: 'programming', description: 'Bidirectional conversion between Decimal and Binary representations with validation.', icon: Binary, keywords: ['binary', 'decimal', 'bits', 'base2', 'programming'] },
  { id: 'number-base-converter', name: 'Multi-Base Number Converter', category: 'programming', description: 'Convert values instantaneously across Decimal (10), Binary (2), Octal (8), and Hex (16).', icon: Cpu, keywords: ['hex', 'octal', 'binary', 'decimal', 'base'] },
  { id: 'unit-converter', name: 'Universal Unit Converter', category: 'programming', description: 'Accurate scientific conversion for Length, Mass, Temperature, Speed, and Time.', icon: Compass, keywords: ['unit', 'converter', 'metric', 'length', 'weight', 'temperature'] },
  { id: 'data-size-converter', name: 'Digital Data Size Converter', category: 'programming', description: 'Convert capacity across Bytes, KB, MB, GB, and TB in Binary (1024) & Decimal (1000).', icon: HardDrive, keywords: ['bytes', 'kb', 'mb', 'gb', 'tb', 'data size', 'storage'] },
  { id: 'password-generator', name: 'Secure Password Generator', category: 'programming', description: 'Generate cryptographically strong passwords locally with zero server transmission.', icon: Key, keywords: ['password', 'generator', 'security', 'crypto', 'random', 'pin'] },

  // College Utilities
  { id: 'age-calculator', name: 'Age & Milestone Calculator', category: 'college', description: 'Exact age in years, months, days, total hours lived, and countdown to next birthday.', icon: Cake, keywords: ['age', 'birthday', 'date of birth', 'calendar', 'years'] },
  { id: 'date-difference', name: 'Date Difference & Working Days', category: 'college', description: 'Calculate exact elapsed days, calendar weeks, and business days between two dates.', icon: CalendarRange, keywords: ['date difference', 'days between', 'working days', 'semester length'] },
  { id: 'marks-grade-calc', name: 'Marks & Letter Grade Scale', category: 'college', description: 'Convert percentage marks into standard university 10-point grades (O, A+, A, B, C, F).', icon: FileCheck, keywords: ['grades', 'marks', 'scale', 'letter grade', 'pass criteria'] },
];

export const StudentToolkitScreen = () => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { user, token } = useAuth();
  const userId = user?.userId || null;
  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 44) + 8;

  // Active Main Tab
  const [activeTab, setActiveTab] = useState<'tasks' | 'pomodoro' | 'locker' | 'rewards' | 'tools'>('tasks');
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // --- Tasks State (live backend) ---
  const [tasks, setTasks] = useState<any[]>([]);
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);

  // --- Focus Timer (Pomodoro) State ---
  const [timerMode, setTimerMode] = useState<'focus' | 'shortBreak' | 'longBreak'>('focus');
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [pomodoroStats, setPomodoroStats] = useState({ totalSessionsCompleted: 0, totalFocusMinutes: 0 });

  // --- Locker Vault State (live encrypted vault) ---
  const [lockerDocs, setLockerDocs] = useState<any[]>([]);
  const [lockerSummary, setLockerSummary] = useState<any>({ usedFormatted: '0 MB', quotaFormatted: '100 MB' });
  const [showAddDocModal, setShowAddDocModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocCategory, setNewDocCategory] = useState('Academics');
  const [pickedVaultFile, setPickedVaultFile] = useState<{ name: string; uri: string; base64Data?: string } | null>(null);

  // --- Rewards State (live wallet & achievements) ---
  const [rewardsWallet, setRewardsWallet] = useState<any>({
    currentBalance: 0,
    currentTier: 'Campus Starter',
    pointsToNextTier: 100,
  });
  const [rewardsAchievements, setRewardsAchievements] = useState<any[]>([]);
  const [rewardsHistory, setRewardsHistory] = useState<any[]>([]);

  // --- Tools & Search State ---
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);

  // Load Data from Backend
  const fetchToolkitData = async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [favs, prodData, lockerData, rewData] = await Promise.all([
        toolkitApi.getFavorites(token, userId).catch(() => []),
        toolkitApi.getProductivityBootstrap(token, userId).catch(() => null),
        toolkitApi.getLockerBootstrap(token, userId).catch(() => null),
        toolkitApi.getRewardsBootstrap(token, userId).catch(() => null),
      ]);
      setFavorites(favs || []);
      if (prodData) {
        setTasks(prodData.tasks || []);
        if (prodData.pomodoroStats) setPomodoroStats(prodData.pomodoroStats);
      }
      if (lockerData) {
        setLockerDocs(lockerData.documents || []);
        if (lockerData.summary) setLockerSummary(lockerData.summary);
      }
      if (rewData) {
        if (rewData.wallet) setRewardsWallet(rewData.wallet);
        setRewardsAchievements(rewData.achievements || []);
        setRewardsHistory(rewData.history || []);
      }
      if (!prodData && !lockerData && !rewData) {
        setLoadError('Unable to reach Student Toolkit services. Tap Retry.');
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load toolkit data.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    void fetchToolkitData();
  }, [token, userId]);

  // Focus Timer Countdown Effect
  useEffect(() => {
    let interval: any = null;
    if (timerRunning) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            setTimerRunning(false);
            Alert.alert(
              'Session Complete! 🎉',
              timerMode === 'focus'
                ? 'Great focus session completed! +25 Karma Points awarded.'
                : 'Break ended! Ready to start the next session?'
            );
            if (timerMode === 'focus') {
              (async () => {
                try {
                  const updated = await toolkitApi.completePomodoroSession(25, token, userId);
                  if (updated?.stats) setPomodoroStats(updated.stats);
                  else {
                    setPomodoroStats((s) => ({
                      totalSessionsCompleted: s.totalSessionsCompleted + 1,
                      totalFocusMinutes: s.totalFocusMinutes + 25,
                    }));
                  }
                  setRewardsWallet((w: any) => ({
                    ...w,
                    currentBalance: (w?.currentBalance || 0) + 25,
                  }));
                } catch {
                  setPomodoroStats((s) => ({
                    totalSessionsCompleted: s.totalSessionsCompleted + 1,
                    totalFocusMinutes: s.totalFocusMinutes + 25,
                  }));
                }
              })();
            }
            return timerMode === 'focus' ? 25 * 60 : 5 * 60;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timerRunning, timerMode, userId]);

  // Task Handlers
  const handleToggleTask = async (task: any) => {
    const updated = { ...task, completed: !task.completed };
    setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    try {
      await toolkitApi.updateTask(task.id, { completed: updated.completed }, token, userId);
    } catch {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
      Alert.alert('Sync Failed', 'Could not update task status on server.');
    }
  };

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) {
      Alert.alert('Required', 'Please enter a task title.');
      return;
    }
    const tempTask = {
      id: `task_${Date.now()}`,
      title: newTaskTitle.trim(),
      subject: newTaskSubject.trim() || 'General',
      priority: newTaskPriority,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [tempTask, ...prev]);
    setNewTaskTitle('');
    setNewTaskSubject('');
    setShowAddTaskModal(false);
    try {
      const saved = await toolkitApi.saveTask(tempTask, token, userId);
      if (saved?.id) {
        setTasks((prev) => prev.map((t) => (t.id === tempTask.id ? saved : t)));
      }
    } catch {
      setTasks((prev) => prev.filter((t) => t.id !== tempTask.id));
      Alert.alert('Save Failed', 'Could not save task to server. Please retry.');
    }
  };

  const handleDeleteTask = async (id: string) => {
    const prevTasks = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      await toolkitApi.deleteTask(id, token, userId);
    } catch {
      setTasks(prevTasks);
      Alert.alert('Delete Failed', 'Could not remove task from server.');
    }
  };

  // Locker Handlers
  const handlePickVaultFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.length) {
        const asset = res.assets[0];
        const response = await fetch(asset.uri);
        const blob = await response.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          setPickedVaultFile({
            name: asset.name || 'document.pdf',
            uri: asset.uri,
            base64Data: typeof reader.result === 'string' ? reader.result : undefined,
          });
          if (!newDocTitle.trim()) {
            setNewDocTitle((asset.name || 'Document').replace(/\.[^/.]+$/, ''));
          }
        };
        reader.readAsDataURL(blob);
      }
    } catch (err: any) {
      Alert.alert('File Selection Error', err?.message || 'Unable to select file.');
    }
  };

  const handleAddLockerDoc = async () => {
    if (!newDocTitle.trim()) {
      Alert.alert('Required', 'Please enter a document title.');
      return;
    }
    const payload = {
      title: newDocTitle.trim(),
      category: newDocCategory,
      format: pickedVaultFile?.name.split('.').pop()?.toUpperCase() || 'PDF',
      fileName: pickedVaultFile?.name,
      base64Data: pickedVaultFile?.base64Data,
      ownerName: user?.fullName || 'Student',
      tags: ['Verified Student Document'],
    };
    try {
      const saved = await toolkitApi.addLockerDocument(payload, token, userId);
      setLockerDocs((prev) => [saved, ...prev]);
      setShowAddDocModal(false);
      setNewDocTitle('');
      setPickedVaultFile(null);
      Alert.alert('Saved to Vault', 'Document securely encrypted with AES-256 and stored in your vault.');
    } catch (err: any) {
      Alert.alert('Upload Failed', err?.message || 'Could not encrypt and store document on server.');
    }
  };

  const handleDeleteDoc = async (id: string) => {
    Alert.alert('Delete Document', 'Are you sure you want to remove this document from your vault?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const prevDocs = lockerDocs;
          setLockerDocs((prev) => prev.filter((d) => d.id !== id));
          try {
            await toolkitApi.deleteLockerDocument(id, token, userId);
          } catch (err: any) {
            setLockerDocs(prevDocs);
            Alert.alert('Delete Failed', err?.message || 'Could not remove document from vault.');
          }
        },
      },
    ]);
  };

  // Tools Handlers
  const toggleFavorite = async (toolId: string) => {
    const isFav = favorites.includes(toolId);
    const newFavs = isFav ? favorites.filter((id) => id !== toolId) : [...favorites, toolId];
    setFavorites(newFavs);
    try {
      await toolkitApi.toggleFavorite(toolId, isFav, token, userId);
    } catch {}
  };

  const handleOpenTool = (toolId: string) => {
    setActiveToolId(toolId);
    void toolkitApi.recordHistory(toolId, undefined, token, userId).catch(() => {});
  };

  const copyToClipboard = (text: string) => {
    Clipboard.setString(text);
    Alert.alert('Copied!', 'Copied to clipboard.');
  };

  const filteredTasks = useMemo(() => {
    if (taskFilter === 'pending') return tasks.filter((t) => !t.completed);
    if (taskFilter === 'completed') return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, taskFilter]);

  const filteredTools = useMemo(() => {
    return MOBILE_TOOLS.filter((t) => {
      if (onlyFavorites && !favorites.includes(t.id)) return false;
      if (selectedCategory !== 'all' && t.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = t.name.toLowerCase().includes(q);
        const matchesDesc = t.description.toLowerCase().includes(q);
        const matchesKeywords = t.keywords.some((k) => k.toLowerCase().includes(q));
        if (!matchesName && !matchesDesc && !matchesKeywords) return false;
      }
      return true;
    });
  }, [selectedCategory, onlyFavorites, favorites, searchQuery]);

  const categories = [
    { id: 'all', label: 'All' },
    { id: 'calculators', label: 'Calculators' },
    { id: 'productivity', label: 'Productivity' },
    { id: 'documents', label: 'Text & Docs' },
    { id: 'programming', label: 'Tech & Code' },
    { id: 'college', label: 'College' },
  ];

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Safe Area Header */}
      <View style={[styles.header, { paddingTop: topPadding, backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Student Toolkit</Text>
            <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
              Tasks, Focus Timer, Digital Locker Vault & Academic Tools
            </Text>
          </View>
        </View>
      </View>

      {/* Main Tab Navigation Switcher */}
      <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mainTabScroll}>
          <TouchableOpacity
            style={[styles.mainTabBtn, activeTab === 'tasks' && [styles.mainTabActive, { borderBottomColor: colors.primary }]]}
            onPress={() => setActiveTab('tasks')}
          >
            <CheckSquare size={16} color={activeTab === 'tasks' ? colors.primary : colors.textMuted} />
            <Text style={[styles.mainTabText, { color: activeTab === 'tasks' ? colors.primary : colors.textMuted, fontWeight: activeTab === 'tasks' ? '700' : '500' }]}>
              Tasks ({tasks.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, activeTab === 'pomodoro' && [styles.mainTabActive, { borderBottomColor: colors.primary }]]}
            onPress={() => setActiveTab('pomodoro')}
          >
            <Timer size={16} color={activeTab === 'pomodoro' ? colors.primary : colors.textMuted} />
            <Text style={[styles.mainTabText, { color: activeTab === 'pomodoro' ? colors.primary : colors.textMuted, fontWeight: activeTab === 'pomodoro' ? '700' : '500' }]}>
              Focus Timer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, activeTab === 'locker' && [styles.mainTabActive, { borderBottomColor: colors.primary }]]}
            onPress={() => setActiveTab('locker')}
          >
            <Lock size={16} color={activeTab === 'locker' ? colors.primary : colors.textMuted} />
            <Text style={[styles.mainTabText, { color: activeTab === 'locker' ? colors.primary : colors.textMuted, fontWeight: activeTab === 'locker' ? '700' : '500' }]}>
              Locker Vault ({lockerDocs.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, activeTab === 'rewards' && [styles.mainTabActive, { borderBottomColor: colors.primary }]]}
            onPress={() => setActiveTab('rewards')}
          >
            <Award size={16} color={activeTab === 'rewards' ? colors.primary : colors.textMuted} />
            <Text style={[styles.mainTabText, { color: activeTab === 'rewards' ? colors.primary : colors.textMuted, fontWeight: activeTab === 'rewards' ? '700' : '500' }]}>
              Rewards ({rewardsWallet?.currentBalance || 1450})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.mainTabBtn, activeTab === 'tools' && [styles.mainTabActive, { borderBottomColor: colors.primary }]]}
            onPress={() => setActiveTab('tools')}
          >
            <Calculator size={16} color={activeTab === 'tools' ? colors.primary : colors.textMuted} />
            <Text style={[styles.mainTabText, { color: activeTab === 'tools' ? colors.primary : colors.textMuted, fontWeight: activeTab === 'tools' ? '700' : '500' }]}>
              All Tools ({MOBILE_TOOLS.length})
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* --- TAB 1: TASKS --- */}
      {activeTab === 'tasks' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Quick Add Task Input */}
          <View style={[styles.addTaskBox, { backgroundColor: colors.surface, borderColor: colors.borderLight }, Shadows.card]}>
            <TextInput
              placeholder="Add a study goal or homework task..."
              placeholderTextColor={colors.textMuted}
              value={newTaskTitle}
              onChangeText={setNewTaskTitle}
              style={[styles.addTaskInput, { color: colors.text }]}
              onSubmitEditing={handleAddTask}
            />
            <TouchableOpacity
              style={[styles.addTaskBtn, { backgroundColor: colors.primary }]}
              onPress={handleAddTask}
            >
              <Plus size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>

          {/* Filter Pills */}
          <View style={styles.filterPillRow}>
            {(['all', 'pending', 'completed'] as const).map((f) => (
              <TouchableOpacity
                key={f}
                style={[
                  styles.filterPill,
                  taskFilter === f
                    ? { backgroundColor: colors.primary }
                    : { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1 },
                ]}
                onPress={() => setTaskFilter(f)}
              >
                <Text style={[styles.filterPillText, { color: taskFilter === f ? '#ffffff' : colors.textMuted }]}>
                  {f.charAt(0).toUpperCase() + f.slice(1)} ({f === 'all' ? tasks.length : f === 'pending' ? tasks.filter((t) => !t.completed).length : tasks.filter((t) => t.completed).length})
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Task Items */}
          {filteredTasks.length === 0 ? (
            <View style={styles.emptyContainer}>
              <CheckSquare size={44} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No tasks in this list</Text>
              <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                Add your assignments, exam revisions, and project deadlines above to stay ahead.
              </Text>
            </View>
          ) : (
            filteredTasks.map((t) => (
              <View
                key={t.id}
                style={[
                  styles.taskItem,
                  { backgroundColor: colors.surface, borderColor: colors.borderLight },
                  Shadows.card,
                ]}
              >
                <TouchableOpacity
                  onPress={() => handleToggleTask(t)}
                  style={styles.taskCheckTouch}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {t.completed ? (
                    <CheckCircle2 size={22} color="#10b981" />
                  ) : (
                    <Circle size={22} color={colors.textMuted} />
                  )}
                </TouchableOpacity>

                <View style={styles.taskContent}>
                  <Text
                    style={[
                      styles.taskTitle,
                      { color: t.completed ? colors.textMuted : colors.text },
                      t.completed && styles.taskTitleCompleted,
                    ]}
                  >
                    {t.title}
                  </Text>
                  <View style={styles.taskMetaRow}>
                    <Text style={[styles.taskSubject, { color: colors.primary }]}>{t.subject || 'General'}</Text>
                    {t.priority === 'high' && (
                      <View style={[styles.priorityBadge, { backgroundColor: '#ef444420' }]}>
                        <Text style={{ color: '#ef4444', fontSize: 10, fontWeight: '700' }}>HIGH</Text>
                      </View>
                    )}
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => handleDeleteTask(t.id)}
                  style={styles.taskDeleteBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Trash2 size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* --- TAB 2: POMODORO FOCUS TIMER --- */}
      {activeTab === 'pomodoro' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Mode Switcher */}
          <View style={styles.timerModeRow}>
            <TouchableOpacity
              style={[
                styles.timerModeBtn,
                timerMode === 'focus' ? { backgroundColor: colors.primary } : { backgroundColor: colors.surfaceElevated },
              ]}
              onPress={() => {
                setTimerRunning(false);
                setTimerMode('focus');
                setTimerSeconds(25 * 60);
              }}
            >
              <Text style={{ color: timerMode === 'focus' ? '#ffffff' : colors.textMuted, fontWeight: '700', fontSize: 13 }}>
                Deep Focus (25m)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.timerModeBtn,
                timerMode === 'shortBreak' ? { backgroundColor: '#10b981' } : { backgroundColor: colors.surfaceElevated },
              ]}
              onPress={() => {
                setTimerRunning(false);
                setTimerMode('shortBreak');
                setTimerSeconds(5 * 60);
              }}
            >
              <Text style={{ color: timerMode === 'shortBreak' ? '#ffffff' : colors.textMuted, fontWeight: '700', fontSize: 13 }}>
                Short Break (5m)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.timerModeBtn,
                timerMode === 'longBreak' ? { backgroundColor: '#8b5cf6' } : { backgroundColor: colors.surfaceElevated },
              ]}
              onPress={() => {
                setTimerRunning(false);
                setTimerMode('longBreak');
                setTimerSeconds(15 * 60);
              }}
            >
              <Text style={{ color: timerMode === 'longBreak' ? '#ffffff' : colors.textMuted, fontWeight: '700', fontSize: 13 }}>
                Long Break (15m)
              </Text>
            </TouchableOpacity>
          </View>

          {/* Clock Dial Card */}
          <View style={[styles.timerCard, { backgroundColor: colors.surface, borderColor: colors.borderLight }, Shadows.card]}>
            <Text style={[styles.timerModeTitle, { color: timerMode === 'focus' ? colors.primary : '#10b981' }]}>
              {timerMode === 'focus' ? 'DEEP STUDY PROTOCOL' : 'REST & RECHARGE'}
            </Text>
            <Text style={[styles.timerDisplay, { color: colors.text }]}>{formatTimer(timerSeconds)}</Text>
            <Text style={[styles.timerSubtitle, { color: colors.textMuted }]}>
              {timerRunning ? 'Session running • Stay focused!' : 'Tap Start to begin distraction-free study'}
            </Text>

            <View style={styles.timerControlsRow}>
              <TouchableOpacity
                style={[styles.timerBtn, { backgroundColor: timerRunning ? '#f59e0b' : colors.primary }]}
                onPress={() => setTimerRunning(!timerRunning)}
                activeOpacity={0.8}
              >
                {timerRunning ? <Pause size={20} color="#fff" /> : <Play size={20} color="#fff" />}
                <Text style={styles.timerBtnText}>{timerRunning ? 'Pause Session' : 'Start Focus'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.timerResetBtn, { borderColor: colors.border, backgroundColor: colors.surfaceElevated }]}
                onPress={() => {
                  setTimerRunning(false);
                  setTimerSeconds(timerMode === 'focus' ? 25 * 60 : timerMode === 'shortBreak' ? 5 * 60 : 15 * 60);
                }}
              >
                <RotateCcw size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Focus Stats Card */}
          <View style={[styles.statsCard, { backgroundColor: colors.surface, borderColor: colors.borderLight }, Shadows.card]}>
            <View style={styles.statCol}>
              <Text style={[styles.statVal, { color: colors.primary }]}>{pomodoroStats.totalSessionsCompleted}</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Completed Sessions</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.borderLight }]} />
            <View style={styles.statCol}>
              <Text style={[styles.statVal, { color: '#10b981' }]}>{pomodoroStats.totalFocusMinutes}m</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Total Focus Time</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.borderLight }]} />
            <View style={styles.statCol}>
              <Text style={[styles.statVal, { color: '#f59e0b' }]}>+25</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Karma Per Session</Text>
            </View>
          </View>
        </ScrollView>
      )}

      {/* --- TAB 3: LOCKER VAULT --- */}
      {activeTab === 'locker' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Vault Security Banner */}
          <View style={[styles.vaultBanner, { backgroundColor: '#092653', borderWidth: 1, borderColor: '#F7941D' }]}>
            <View style={styles.vaultIconWrapper}>
              <Lock size={22} color="#F7941D" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.vaultTitle}>Encrypted Student Vault</Text>
              <Text style={styles.vaultSub}>
                AES-256 client-encrypted storage for IDs, certificates, and academic credentials.
              </Text>
            </View>
          </View>

          {/* Storage Quota */}
          <View style={[styles.quotaCard, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>Encrypted Vault Quota</Text>
              <Text style={{ fontSize: 12, color: colors.textMuted }}>
                {lockerSummary.usedFormatted} of {lockerSummary.quotaFormatted}
              </Text>
            </View>
            <View style={styles.quotaBarBg}>
              <View style={[styles.quotaBarFill, { backgroundColor: colors.primary, width: '5%' }]} />
            </View>
          </View>

          {/* Add Document Action */}
          <TouchableOpacity
            style={[styles.addDocBtn, { backgroundColor: colors.primary }]}
            onPress={() => setShowAddDocModal(true)}
          >
            <Plus size={18} color="#ffffff" />
            <Text style={styles.addDocBtnText}>Encrypt & Upload New Document</Text>
          </TouchableOpacity>

          {/* Documents List */}
          {lockerDocs.map((doc) => (
            <View
              key={doc.id}
              style={[
                styles.lockerItem,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
                Shadows.card,
              ]}
            >
              <View style={[styles.docIconBox, { backgroundColor: colors.primary + '15' }]}>
                <FileText size={20} color={colors.primary} />
              </View>

              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text style={[styles.lockerDocName, { color: colors.text }]} numberOfLines={1}>
                  {doc.title}
                </Text>
                <Text style={[styles.lockerDocMeta, { color: colors.textMuted }]}>
                  {doc.category} • {doc.fileFormat || 'PDF'} • {(doc.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => handleDeleteDoc(doc.id)}
                style={{ padding: 6 }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Trash2 size={18} color="#ef4444" />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      {/* --- TAB 4: REWARDS --- */}
      {activeTab === 'rewards' && (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Karma Hero Card */}
          <View style={[styles.rewardsCard, { backgroundColor: colors.surface, borderColor: colors.borderLight }, Shadows.card]}>
            <Award size={40} color="#f59e0b" style={{ marginBottom: 6 }} />
            <Text style={[styles.pointsVal, { color: colors.text }]}>{rewardsWallet?.currentBalance || 1450}</Text>
            <Text style={[styles.pointsLabel, { color: colors.textMuted }]}>KAMPUS Academic Karma Points</Text>
            <View style={styles.tierPill}>
              <Text style={{ color: '#f59e0b', fontSize: 13, fontWeight: '800' }}>
                {rewardsWallet?.currentTier || 'Silver Scholar Level 3'}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 8 }}>
              {rewardsWallet?.pointsToNextTier || 350} pts to unlock Gold Scholar Level 4
            </Text>
          </View>

          {/* Unlocked Badges */}
          <Text style={[styles.sectionHeading, { color: colors.text }]}>Earned Academic Badges</Text>
          {rewardsAchievements.map((ach) => (
            <View
              key={ach.id}
              style={[
                styles.achievementCard,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
                Shadows.card,
              ]}
            >
              <View style={[styles.badgeIconBox, { backgroundColor: '#f59e0b15' }]}>
                <Award size={22} color="#f59e0b" />
              </View>
              <View style={{ flex: 1, marginHorizontal: 12 }}>
                <Text style={[styles.achTitle, { color: colors.text }]}>{ach.title}</Text>
                <Text style={[styles.achDesc, { color: colors.textMuted }]}>{ach.description}</Text>
              </View>
              <View style={styles.ptsRewardBadge}>
                <Text style={styles.ptsRewardText}>+{ach.earnedPoints} pts</Text>
              </View>
            </View>
          ))}

          {/* Recent Points Activity */}
          <Text style={[styles.sectionHeading, { color: colors.text, marginTop: 16 }]}>Karma Activity Log</Text>
          {rewardsHistory.map((tx) => (
            <View
              key={tx.id}
              style={[
                styles.historyCard,
                { backgroundColor: colors.surface, borderColor: colors.borderLight },
              ]}
            >
              <CheckCircle2 size={16} color="#10b981" />
              <View style={{ flex: 1, marginHorizontal: 10 }}>
                <Text style={[styles.historyAction, { color: colors.text }]}>{tx.actionName}</Text>
                <Text style={[styles.historyDate, { color: colors.textMuted }]}>{tx.date}</Text>
              </View>
              <Text style={{ color: '#10b981', fontWeight: '800', fontSize: 13 }}>+{tx.points} pts</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* --- TAB 5: ALL TOOLS & CALCULATORS --- */}
      {activeTab === 'tools' && (
        <View style={{ flex: 1 }}>
          {/* Search Bar */}
          <View style={[styles.searchBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, margin: 12, marginBottom: 8 }]}>
            <Search size={16} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              placeholder="Search tools (e.g. attendance, cgpa, pomodoro)..."
              placeholderTextColor={colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={[styles.searchInput, { color: colors.text }]}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Category Filter Pills */}
          <View style={{ height: 44 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
              <TouchableOpacity
                style={[
                  styles.categoryPill,
                  onlyFavorites
                    ? { backgroundColor: '#f59e0b' }
                    : { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1 },
                ]}
                onPress={() => setOnlyFavorites(!onlyFavorites)}
              >
                <Star size={12} color={onlyFavorites ? '#ffffff' : colors.textMuted} fill={onlyFavorites ? '#ffffff' : 'transparent'} />
                <Text style={[styles.categoryText, { color: onlyFavorites ? '#ffffff' : colors.textSecondary }]}>
                  Favorites ({favorites.length})
                </Text>
              </TouchableOpacity>

              {categories.map((c) => {
                const isSelected = selectedCategory === c.id && !onlyFavorites;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[
                      styles.categoryPill,
                      isSelected
                        ? { backgroundColor: colors.primary }
                        : { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 1 },
                    ]}
                    onPress={() => {
                      setSelectedCategory(c.id);
                      setOnlyFavorites(false);
                    }}
                  >
                    <Text style={[styles.categoryText, { color: isSelected ? '#ffffff' : colors.textSecondary }]}>
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Tools List */}
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {filteredTools.map((tool) => {
              const IconComp = tool.icon;
              const isFav = favorites.includes(tool.id);

              return (
                <TouchableOpacity
                  key={tool.id}
                  style={[
                    styles.toolCard,
                    { backgroundColor: colors.surface, borderColor: colors.borderLight },
                    Shadows.card,
                  ]}
                  onPress={() => handleOpenTool(tool.id)}
                >
                  <View style={[styles.toolIconWrapper, { backgroundColor: colors.primary + '15' }]}>
                    <IconComp size={22} color={colors.primary} />
                  </View>

                  <View style={{ flex: 1, marginHorizontal: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={[styles.toolName, { color: colors.text }]}>{tool.name}</Text>
                      <TouchableOpacity onPress={() => toggleFavorite(tool.id)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Star size={18} color={isFav ? '#f59e0b' : colors.textMuted} fill={isFav ? '#f59e0b' : 'transparent'} />
                      </TouchableOpacity>
                    </View>
                    <Text style={[styles.toolDesc, { color: colors.textMuted }]} numberOfLines={2}>
                      {tool.description}
                    </Text>
                  </View>

                  <ChevronRight size={18} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Add Document Modal */}
      <Modal visible={showAddDocModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Document to Vault</Text>
              <TouchableOpacity onPress={() => setShowAddDocModal(false)}>
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>
            <View style={{ padding: 16 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginBottom: 4 }}>Document Title</Text>
              <TextInput
                placeholder="e.g. Migration Certificate"
                placeholderTextColor={colors.textMuted}
                value={newDocTitle}
                onChangeText={setNewDocTitle}
                style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 14 }]}
              />
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginBottom: 4 }}>Category</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                {['Academics', 'ID & Verification', 'Certificates'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[
                      styles.filterPill,
                      newDocCategory === cat ? { backgroundColor: colors.primary } : { backgroundColor: colors.surfaceElevated },
                    ]}
                    onPress={() => setNewDocCategory(cat)}
                  >
                    <Text style={{ color: newDocCategory === cat ? '#fff' : colors.textMuted, fontSize: 12, fontWeight: '700' }}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                style={[styles.outlineBtn, { borderColor: colors.border, marginBottom: 16, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }]}
                onPress={handlePickVaultFile}
              >
                <FileText size={16} color={colors.primary} />
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
                  {pickedVaultFile ? `Selected: ${pickedVaultFile.name}` : 'Attach PDF / Image File (Optional)'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.addDocBtn, { backgroundColor: colors.primary }]}
                onPress={handleAddLockerDoc}
              >
                <ShieldCheck size={18} color="#fff" />
                <Text style={styles.addDocBtnText}>Encrypt & Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Interactive Tool Modal */}
      {activeToolId && (
        <Modal visible={Boolean(activeToolId)} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {/* Modal Top Bar */}
              <View style={[styles.modalHeader, { borderBottomColor: colors.borderLight }]}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {MOBILE_TOOLS.find((t) => t.id === activeToolId)?.name}
                </Text>
                <TouchableOpacity onPress={() => setActiveToolId(null)} style={styles.modalCloseBtn}>
                  <X size={20} color={colors.text} />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={{ padding: Spacing.md }} showsVerticalScrollIndicator={false}>
                {activeToolId === 'scientific-calc' && <ScientificCalculatorMobile />}
                {activeToolId === 'attendance-calc' && <AttendanceCalculatorMobile />}
                {activeToolId === 'cgpa-calc' && <CgpaCalculatorMobile />}
                {activeToolId === 'sgpa-calc' && <SgpaCalculatorMobile />}
                {activeToolId === 'percentage-calc' && <PercentageCalculatorMobile />}
                {activeToolId === 'pomodoro-timer' && <PomodoroMobile />}
                {activeToolId === 'todo-list' && (
                  <TodoListMobile
                    tasks={tasks}
                    onAdd={async (title: string) => {
                      const saved = await toolkitApi.saveTask(
                        { id: `task_${Date.now()}`, title, subject: 'Quick Task', priority: 'medium', completed: false, createdAt: new Date().toISOString() },
                        token,
                        userId
                      );
                      setTasks((p) => [saved || { id: `task_${Date.now()}`, title, completed: false }, ...p]);
                    }}
                    onToggle={(task: any) => void handleToggleTask(task)}
                    onDelete={(id: string) => void handleDeleteTask(id)}
                  />
                )}
                {activeToolId === 'word-counter' && <WordCounterMobile />}
                {activeToolId === 'case-converter' && <CaseConverterMobile copyToClipboard={copyToClipboard} />}
                {activeToolId === 'text-cleaner' && <TextCleanerMobile copyToClipboard={copyToClipboard} />}
                {activeToolId === 'password-generator' && <PasswordGeneratorMobile copyToClipboard={copyToClipboard} />}
                {activeToolId === 'binary-converter' && <BinaryConverterMobile copyToClipboard={copyToClipboard} />}
                {activeToolId === 'number-base-converter' && <NumberBaseConverterMobile />}
                {activeToolId === 'unit-converter' && <UnitConverterMobile />}
                {activeToolId === 'data-size-converter' && <DataSizeConverterMobile />}
                {activeToolId === 'age-calculator' && <AgeCalculatorMobile />}
                {activeToolId === 'date-difference' && <DateDifferenceMobile />}
                {activeToolId === 'marks-grade-calc' && <MarksGradeMobile />}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

// ============================================================================
// MOBILE SUB-COMPONENTS
// ============================================================================

const ScientificCalculatorMobile: React.FC = () => {
  const { colors } = useTheme();
  const [expr, setExpr] = useState('');
  const [mode, setMode] = useState<'deg' | 'rad'>('deg');
  const { result, error } = evaluateScientificExpression(expr, mode);

  const append = (v: string) => setExpr((p) => p + v);

  return (
    <View>
      <View style={[styles.calcDisplay, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
          <TouchableOpacity onPress={() => setMode(mode === 'deg' ? 'rad' : 'deg')} style={styles.degBadge}>
            <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>{mode.toUpperCase()}</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{expr || '0'}</Text>
        </View>
        <Text style={[styles.calcResultText, { color: colors.text }]}>
          {error ? <Text style={{ color: colors.error, fontSize: 14 }}>{error}</Text> : result ?? 0}
        </Text>
      </View>

      <View style={styles.calcGrid}>
        {['sin(', 'cos(', 'tan(', 'pi', 'AC', 'log(', 'ln(', 'sqrt(', '^', '⌫', '(', ')', '!', '%', '÷', '7', '8', '9', '×', '−', '4', '5', '6', '+', 'e', '1', '2', '3', '0', '.'].map((token) => (
          <TouchableOpacity
            key={token}
            style={[
              styles.calcBtn,
              token === 'AC' ? { backgroundColor: colors.error + '20' } : { backgroundColor: colors.surfaceElevated },
            ]}
            onPress={() => {
              if (token === 'AC') setExpr('');
              else if (token === '⌫') setExpr((p) => p.slice(0, -1));
              else if (token === '÷') append('/');
              else if (token === '×') append('*');
              else if (token === '−') append('-');
              else append(token);
            }}
          >
            <Text style={[styles.calcBtnText, { color: token === 'AC' ? colors.error : colors.text }]}>{token}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const AttendanceCalculatorMobile: React.FC = () => {
  const { colors } = useTheme();
  const [attended, setAttended] = useState('38');
  const [total, setTotal] = useState('48');
  const [target, setTarget] = useState('75');

  const res = calculateAttendance(parseInt(attended, 10) || 0, parseInt(total, 10) || 1, parseInt(target, 10) || 75);

  return (
    <View>
      <View style={[styles.heroCard, { backgroundColor: res.isSafe ? '#10b981' : '#ef4444' }]}>
        <Text style={{ color: '#ffffff', fontSize: 12, textTransform: 'uppercase', fontWeight: 'bold' }}>Current Attendance</Text>
        <Text style={{ color: '#ffffff', fontSize: 36, fontWeight: '900', marginVertical: 4 }}>{res.currentPercentage}%</Text>
        <Text style={{ color: '#ffffff', fontSize: 12, lineHeight: 18 }}>{res.explanation}</Text>
      </View>

      <View style={{ marginTop: 16 }}>
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Attended Classes</Text>
        <TextInput
          keyboardType="numeric"
          value={attended}
          onChangeText={setAttended}
          style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 12 }]}>Total Held Classes</Text>
        <TextInput
          keyboardType="numeric"
          value={total}
          onChangeText={setTotal}
          style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
        />

        <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 12 }]}>Target Percentage (%)</Text>
        <TextInput
          keyboardType="numeric"
          value={target}
          onChangeText={setTarget}
          style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
        />
      </View>
    </View>
  );
};

const CgpaCalculatorMobile: React.FC = () => {
  const { colors } = useTheme();
  const [sems, setSems] = useState([
    { semester: 1, credits: 20, sgpa: 8.5 },
    { semester: 2, credits: 22, sgpa: 8.2 },
    { semester: 3, credits: 24, sgpa: 8.8 },
  ]);

  const res = calculateCGPA(sems);

  return (
    <View>
      <View style={[styles.heroCard, { backgroundColor: colors.primary }]}>
        <Text style={{ color: '#ffffff', fontSize: 12, textTransform: 'uppercase', fontWeight: 'bold' }}>Overall CGPA</Text>
        <Text style={{ color: '#ffffff', fontSize: 36, fontWeight: '900', marginVertical: 4 }}>{res.cgpa.toFixed(2)}</Text>
        <Text style={{ color: '#e0e7ff', fontSize: 12 }}>AICTE Equivalent: ~{res.percentageEstimate}% ({res.totalCredits} Credits)</Text>
      </View>

      <View style={{ marginTop: 16 }}>
        {sems.map((s, i) => (
          <View key={i} style={[styles.rowItem, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: 'bold', width: 60, fontSize: 12 }}>Sem {s.semester}</Text>
            <View style={{ flex: 1, marginHorizontal: 6 }}>
              <TextInput
                placeholder="Credits"
                keyboardType="numeric"
                value={String(s.credits)}
                onChangeText={(v) => {
                  const val = parseFloat(v) || 0;
                  setSems((p) => p.map((item, idx) => (idx === i ? { ...item, credits: val } : item)));
                }}
                style={[styles.smallInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextInput
                placeholder="SGPA"
                keyboardType="numeric"
                value={String(s.sgpa)}
                onChangeText={(v) => {
                  const val = parseFloat(v) || 0;
                  setSems((p) => p.map((item, idx) => (idx === i ? { ...item, sgpa: val } : item)));
                }}
                style={[styles.smallInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              />
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={[styles.outlineBtn, { borderColor: colors.primary }]}
          onPress={() => setSems((p) => [...p, { semester: p.length + 1, credits: 20, sgpa: 8.0 }])}
        >
          <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 12 }}>+ Add Semester</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const SgpaCalculatorMobile: React.FC = () => {
  const { colors } = useTheme();
  const [courses, setCourses] = useState([
    { name: 'Subject 1', credits: 4, gradePoint: 9 },
    { name: 'Subject 2', credits: 4, gradePoint: 8 },
    { name: 'Subject 3', credits: 3, gradePoint: 9 },
  ]);

  const res = calculateSGPA(courses);

  return (
    <View>
      <View style={[styles.heroCard, { backgroundColor: '#0d9488' }]}>
        <Text style={{ color: '#ffffff', fontSize: 12, textTransform: 'uppercase', fontWeight: 'bold' }}>Semester SGPA</Text>
        <Text style={{ color: '#ffffff', fontSize: 36, fontWeight: '900', marginVertical: 4 }}>{res.sgpa.toFixed(2)}</Text>
        <Text style={{ color: '#ccfbf1', fontSize: 12 }}>Total Credits: {res.totalCredits}</Text>
      </View>

      <View style={{ marginTop: 16 }}>
        {courses.map((c, i) => (
          <View key={i} style={[styles.rowItem, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <TextInput
              placeholder="Subject"
              value={c.name}
              onChangeText={(v) => setCourses((p) => p.map((item, idx) => (idx === i ? { ...item, name: v } : item)))}
              style={[styles.smallInput, { flex: 2, marginRight: 6, backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
            />
            <TextInput
              placeholder="Credits"
              keyboardType="numeric"
              value={String(c.credits)}
              onChangeText={(v) => setCourses((p) => p.map((item, idx) => (idx === i ? { ...item, credits: parseFloat(v) || 0 } : item)))}
              style={[styles.smallInput, { flex: 1, marginRight: 6, backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
            />
            <TextInput
              placeholder="Grade Pt"
              keyboardType="numeric"
              value={String(c.gradePoint)}
              onChangeText={(v) => setCourses((p) => p.map((item, idx) => (idx === i ? { ...item, gradePoint: parseFloat(v) || 0 } : item)))}
              style={[styles.smallInput, { flex: 1, backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
            />
          </View>
        ))}

        <TouchableOpacity
          style={[styles.outlineBtn, { borderColor: '#0d9488' }]}
          onPress={() => setCourses((p) => [...p, { name: `Subject ${p.length + 1}`, credits: 3, gradePoint: 8 }])}
        >
          <Text style={{ color: '#0d9488', fontWeight: 'bold', fontSize: 12 }}>+ Add Course</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const PercentageCalculatorMobile: React.FC = () => {
  const { colors } = useTheme();
  const [a, setA] = useState('420');
  const [b, setB] = useState('500');
  const res = calculatePercentage('marks', parseFloat(a) || 0, parseFloat(b) || 1);

  return (
    <View>
      <View style={[styles.heroCard, { backgroundColor: colors.primary }]}>
        <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>Marks Percentage</Text>
        <Text style={{ color: '#ffffff', fontSize: 36, fontWeight: '900', marginVertical: 4 }}>{res.result}%</Text>
        <Text style={{ color: '#e0e7ff', fontSize: 12 }}>{res.breakdown}</Text>
      </View>
      <View style={{ marginTop: 16 }}>
        <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Marks Obtained</Text>
        <TextInput keyboardType="numeric" value={a} onChangeText={setA} style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]} />
        <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 12 }]}>Total Maximum Marks</Text>
        <TextInput keyboardType="numeric" value={b} onChangeText={setB} style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]} />
      </View>
    </View>
  );
};

const PomodoroMobile: React.FC = () => {
  const { colors } = useTheme();
  const [sec, setSec] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let t: any = null;
    if (running && sec > 0) t = setInterval(() => setSec((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [running, sec]);

  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const time = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

  return (
    <View style={{ alignItems: 'center', paddingVertical: 20 }}>
      <Text style={{ fontSize: 56, fontWeight: '900', color: colors.text, fontVariant: ['tabular-nums'] }}>{time}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>{running ? 'Focusing...' : 'Paused'}</Text>

      <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: running ? colors.warning : colors.primary }]}
          onPress={() => setRunning(!running)}
        >
          <Text style={{ color: '#ffffff', fontWeight: 'bold' }}>{running ? 'Pause' : 'Start Focus'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.outlineBtn, { borderColor: colors.border }]}
          onPress={() => { setRunning(false); setSec(25 * 60); }}
        >
          <RotateCcw size={18} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const TodoListMobile: React.FC<{
  tasks: any[];
  onAdd: (title: string) => Promise<void>;
  onToggle: (task: any) => void;
  onDelete: (id: string) => void;
}> = ({ tasks, onAdd, onToggle, onDelete }) => {
  const { colors } = useTheme();
  const [input, setInput] = useState('');

  const add = async () => {
    const clean = input.trim();
    if (!clean) return;
    setInput('');
    await onAdd(clean).catch(() => Alert.alert('Error', 'Could not save task to server.'));
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <TextInput
          placeholder="New task..."
          value={input}
          onChangeText={setInput}
          style={[styles.inputBox, { flex: 1, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
        />
        <TouchableOpacity onPress={add} style={[styles.primaryBtn, { backgroundColor: colors.primary, paddingHorizontal: 16 }]}>
          <Text style={{ color: '#ffffff', fontWeight: 'bold' }}>Add</Text>
        </TouchableOpacity>
      </View>

      {tasks.length === 0 ? (
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 16 }}>
          No tasks yet. Add your first academic task above.
        </Text>
      ) : (
        tasks.map((t) => (
          <View key={t.id} style={[styles.rowItem, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <TouchableOpacity onPress={() => onToggle(t)} style={{ marginRight: 10 }}>
              {t.completed ? <CheckSquare size={20} color={colors.success} /> : <View style={[styles.squareBox, { borderColor: colors.textMuted }]} />}
            </TouchableOpacity>
            <Text style={{ flex: 1, color: t.completed ? colors.textMuted : colors.text, textDecorationLine: t.completed ? 'line-through' : 'none', fontSize: 13 }}>
              {t.title}
            </Text>
            <TouchableOpacity onPress={() => onDelete(t.id)}>
              <Trash2 size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))
      )}
    </View>
  );
};

const WordCounterMobile: React.FC = () => {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const stats = analyzeText(text);

  return (
    <View>
      <TextInput
        multiline
        numberOfLines={6}
        placeholder="Paste text here to count words..."
        value={text}
        onChangeText={setText}
        style={[styles.textArea, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 20 }}>{stats.words}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 10 }}>Words</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 20 }}>{stats.charactersWithSpaces}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 10 }}>Chars</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: colors.surfaceElevated }]}>
          <Text style={{ color: colors.text, fontWeight: '900', fontSize: 20 }}>{stats.sentences}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 10 }}>Sentences</Text>
        </View>
      </View>
    </View>
  );
};

const CaseConverterMobile: React.FC<{ copyToClipboard: (t: string) => void }> = ({ copyToClipboard }) => {
  const { colors } = useTheme();
  const [text, setText] = useState('hello campus world');

  return (
    <View>
      <TextInput
        multiline
        value={text}
        onChangeText={setText}
        style={[styles.textArea, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 12 }}>
        {['upper', 'lower', 'title', 'sentence', 'camel', 'snake'].map((m) => (
          <TouchableOpacity
            key={m}
            onPress={() => setText((p) => convertTextCase(p, m as any))}
            style={[styles.pillBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: 'bold' }}>{m.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TouchableOpacity onPress={() => copyToClipboard(text)} style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
        <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 12 }}>Copy Result</Text>
      </TouchableOpacity>
    </View>
  );
};

const TextCleanerMobile: React.FC<{ copyToClipboard: (t: string) => void }> = ({ copyToClipboard }) => {
  const { colors } = useTheme();
  const [text, setText] = useState('');

  return (
    <View>
      <TextInput
        multiline
        numberOfLines={6}
        placeholder="Paste text with excessive tabs, spacing, or empty lines..."
        value={text}
        onChangeText={setText}
        style={[styles.textArea, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <TouchableOpacity
        onPress={() => setText((p) => cleanText(p))}
        style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 12 }]}
      >
        <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 12 }}>Strip Extra Spaces & Clean</Text>
      </TouchableOpacity>
    </View>
  );
};

const PasswordGeneratorMobile: React.FC<{ copyToClipboard: (t: string) => void }> = ({ copyToClipboard }) => {
  const { colors } = useTheme();
  const [pwd, setPwd] = useState(() => generateSecurePassword({ length: 16 }));

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
        <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 16, textAlign: 'center' }}>{pwd}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <TouchableOpacity
          onPress={() => setPwd(generateSecurePassword({ length: 16 }))}
          style={[styles.outlineBtn, { borderColor: colors.border }]}
        >
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: 'bold' }}>Regenerate</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => copyToClipboard(pwd)}
          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: 'bold' }}>Copy</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const BinaryConverterMobile: React.FC<{ copyToClipboard: (t: string) => void }> = ({ copyToClipboard }) => {
  const { colors } = useTheme();
  const [val, setVal] = useState('42');
  const res = convertNumberBase(val, 10);

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Decimal (Base 10)</Text>
      <TextInput
        keyboardType="numeric"
        value={val}
        onChangeText={setVal}
        style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, marginTop: 12 }]}>
        <Text style={{ color: colors.textMuted, fontSize: 10 }}>Binary (Base 2):</Text>
        <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 20 }}>{res.binary || '0'}</Text>
      </View>
    </View>
  );
};

const NumberBaseConverterMobile: React.FC = () => {
  const { colors } = useTheme();
  const [val, setVal] = useState('255');
  const res = convertNumberBase(val, 10);

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Decimal Input</Text>
      <TextInput
        keyboardType="numeric"
        value={val}
        onChangeText={setVal}
        style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <View style={{ marginTop: 12, gap: 8 }}>
        <Text style={{ color: colors.text, fontSize: 12 }}>Binary: <Text style={{ fontWeight: 'bold', color: colors.primary }}>{res.binary}</Text></Text>
        <Text style={{ color: colors.text, fontSize: 12 }}>Octal: <Text style={{ fontWeight: 'bold', color: '#0d9488' }}>{res.octal}</Text></Text>
        <Text style={{ color: colors.text, fontSize: 12 }}>Hexadecimal: <Text style={{ fontWeight: 'bold', color: '#6366f1' }}>{res.hex}</Text></Text>
      </View>
    </View>
  );
};

const UnitConverterMobile: React.FC = () => {
  const { colors } = useTheme();
  const [val, setVal] = useState('10');
  const res = convertUniversalUnits(parseFloat(val) || 0, 'length', 'Kilometer', 'Mile');

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Length (Kilometers)</Text>
      <TextInput
        keyboardType="numeric"
        value={val}
        onChangeText={setVal}
        style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, marginTop: 12 }]}>
        <Text style={{ color: colors.textMuted, fontSize: 10 }}>Miles Equivalent:</Text>
        <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 24 }}>{res.toValue} Miles</Text>
        <Text style={{ color: colors.textMuted, fontSize: 10, marginTop: 2 }}>{res.formula}</Text>
      </View>
    </View>
  );
};

const DataSizeConverterMobile: React.FC = () => {
  const { colors } = useTheme();
  const [val, setVal] = useState('1024');
  const res = convertDataSize(parseFloat(val) || 0, 'MB', 'GB');

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Data in Megabytes (MB)</Text>
      <TextInput
        keyboardType="numeric"
        value={val}
        onChangeText={setVal}
        style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, marginTop: 12 }]}>
        <Text style={{ color: colors.textMuted, fontSize: 10 }}>Gigabytes (GB):</Text>
        <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 24 }}>{res.result} GB</Text>
      </View>
    </View>
  );
};

const AgeCalculatorMobile: React.FC = () => {
  const { colors } = useTheme();
  const [dob, setDob] = useState('2004-06-15');
  const res = calculateAge(dob);

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Date of Birth (YYYY-MM-DD)</Text>
      <TextInput
        value={dob}
        onChangeText={setDob}
        style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
      />
      {res && (
        <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, marginTop: 12 }]}>
          <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 28 }}>{res.years} Years Old</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
            {res.months} months, {res.days} days ({res.totalDays.toLocaleString()} total days)
          </Text>
        </View>
      )}
    </View>
  );
};

const DateDifferenceMobile: React.FC = () => {
  const { colors } = useTheme();
  const [start, setStart] = useState('2026-08-01');
  const [end, setEnd] = useState('2026-12-15');
  const res = calculateDateDifference(start, end);

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Start Date (YYYY-MM-DD)</Text>
      <TextInput value={start} onChangeText={setStart} style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]} />
      <Text style={[styles.fieldLabel, { color: colors.textSecondary, marginTop: 10 }]}>End Date (YYYY-MM-DD)</Text>
      <TextInput value={end} onChangeText={setEnd} style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]} />
      {res && (
        <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, marginTop: 12 }]}>
          <Text style={{ color: colors.primary, fontWeight: 'bold', fontSize: 24 }}>{res.totalDays} Total Days</Text>
          <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{res.breakdown}</Text>
        </View>
      )}
    </View>
  );
};

const MarksGradeMobile: React.FC = () => {
  const { colors } = useTheme();
  const [marks, setMarks] = useState('84');
  const res = convertMarksToGrade(parseFloat(marks) || 0, '10-point');

  return (
    <View>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Marks Percentage (%)</Text>
      <TextInput keyboardType="numeric" value={marks} onChangeText={setMarks} style={[styles.inputBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]} />
      <View style={[styles.pwdCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, marginTop: 12 }]}>
        <Text style={{ color: colors.textMuted, fontSize: 10 }}>10-Point Grade:</Text>
        <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 32 }}>{res.grade}</Text>
        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{res.gradePoint} Grade Points ({res.description})</Text>
      </View>
    </View>
  );
};

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
  },
  headerRow: {
    marginBottom: Spacing.sm,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  mainTabScroll: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  mainTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  mainTabActive: {
    borderBottomWidth: 2,
  },
  mainTabText: {
    fontSize: 13,
  },
  addTaskBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 10,
  },
  addTaskInput: {
    flex: 1,
    fontSize: 14,
  },
  addTaskBtn: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  filterPillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  taskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  taskCheckTouch: {
    marginRight: 12,
  },
  taskContent: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  taskTitleCompleted: {
    textDecorationLine: 'line-through',
  },
  taskMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  taskSubject: {
    fontSize: 11,
    fontWeight: '700',
  },
  priorityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  taskDeleteBtn: {
    padding: 6,
    marginLeft: 8,
  },
  timerModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  timerModeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  timerCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
  },
  timerModeTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  timerDisplay: {
    fontSize: 56,
    fontWeight: '900',
    letterSpacing: -1,
    marginVertical: 8,
  },
  timerSubtitle: {
    fontSize: 12,
    marginBottom: 20,
  },
  timerControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  timerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 28,
    height: 48,
    borderRadius: BorderRadius.full,
  },
  timerBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  timerResetBtn: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsCard: {
    flexDirection: 'row',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statVal: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLbl: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 30,
  },
  vaultBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: BorderRadius.lg,
    marginBottom: 14,
  },
  vaultIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vaultTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  vaultSub: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
  quotaCard: {
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  quotaBarBg: {
    height: 6,
    backgroundColor: 'rgba(0,0,0,0.08)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  quotaBarFill: {
    height: 6,
    borderRadius: 3,
  },
  addDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: BorderRadius.md,
    marginBottom: 14,
  },
  addDocBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  lockerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  docIconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockerDocName: {
    fontSize: 13,
    fontWeight: '700',
  },
  lockerDocMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  rewardsCard: {
    alignItems: 'center',
    padding: 24,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    marginBottom: 16,
  },
  pointsVal: {
    fontSize: 44,
    fontWeight: '900',
  },
  pointsLabel: {
    fontSize: 13,
    marginTop: 2,
  },
  tierPill: {
    backgroundColor: '#f59e0b20',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    marginTop: 10,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  achievementCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 8,
  },
  badgeIconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  achDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  ptsRewardBadge: {
    backgroundColor: '#10b98120',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ptsRewardText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '800',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 6,
  },
  historyAction: {
    fontSize: 12,
    fontWeight: '600',
  },
  historyDate: {
    fontSize: 10,
    marginTop: 1,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    height: 38,
    marginVertical: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    paddingVertical: 0,
  },
  categoryScroll: {
    paddingVertical: 4,
    gap: 8,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  scrollContent: {
    padding: Spacing.md,
    gap: 10,
  },
  toolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  toolIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolName: {
    fontSize: 14,
    fontWeight: '700',
  },
  toolDesc: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  modalCard: {
    maxHeight: '85%',
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalCloseBtn: {
    padding: 4,
  },
  heroCard: {
    padding: 16,
    borderRadius: BorderRadius.lg,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  inputBox: {
    height: 40,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  textArea: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: 10,
    fontSize: 12,
    textAlignVertical: 'top',
    height: 100,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 6,
  },
  smallInput: {
    height: 34,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontSize: 11,
  },
  outlineBtn: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtn: {
    borderRadius: BorderRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtn: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
  },
  pwdCard: {
    padding: 14,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    width: '100%',
    alignItems: 'center',
  },
  calcDisplay: {
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 10,
  },
  calcResultText: {
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'right',
  },
  degBadge: {
    backgroundColor: '#092653',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  calcGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'space-between',
  },
  calcBtn: {
    width: '18%',
    height: 38,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  statBox: {
    flex: 1,
    padding: 10,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  squareBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
