import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  Users,
  Plus,
  CheckCircle2,
  Lock,
  Globe,
  MessageCircle,
  Send,
  UserPlus,
  UserCheck,
  BookOpen,
  ArrowLeft,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { BorderRadius, Shadows } from '../../theme/tokens';
import { communityApi } from '../../services/communityApi';
import type {
  CommunityCategory,
  CommunityGroup,
  PublicStudentProfile,
} from '../../../../src/types/community';
import type { ChatConversation, ChatMessage } from '../../../../src/types/chat';

// ============================================================================
// 1. COMMUNITIES & STUDY GROUPS VIEW (Create, Join/Leave, Tasks, Progress)
// ============================================================================
export const CommunitiesAndStudyGroupsView: React.FC<{
  mode: 'communities' | 'study-groups';
  groups: CommunityGroup[];
  currentUserId: string;
  token?: string | null;
  onGroupUpdated: (g: CommunityGroup) => void;
  onGroupCreated: (g: CommunityGroup) => void;
}> = ({ mode, groups, currentUserId, token, onGroupUpdated, onGroupCreated }) => {
  const { colors } = useTheme();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSubject, setNewSubject] = useState('Data Structures & Algorithms');
  const [isPrivate, setIsPrivate] = useState(false);
  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({});

  const filtered = groups.filter((g) =>
    mode === 'study-groups' ? Boolean(g.isStudyGroup || g.category === 'Study Group') : !g.isStudyGroup
  );

  const handleCreate = async () => {
    if (!newName.trim()) {
      Alert.alert('Required', 'Enter a group name.');
      return;
    }
    try {
      const created = await communityApi.createGroup(
        {
          name: newName.trim(),
          description: newDesc.trim() || 'Student peer community and discussions.',
          category: mode === 'study-groups' ? 'Study Group' : ('Academic' as CommunityCategory),
          visibility: isPrivate ? 'private' : 'public',
          isStudyGroup: mode === 'study-groups',
          subject: mode === 'study-groups' ? newSubject.trim() : undefined,
        },
        token,
        currentUserId
      );
      onGroupCreated(created);
      setNewName('');
      setNewDesc('');
      setShowCreate(false);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not create group.');
    }
  };

  return (
    <View>
      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {mode === 'study-groups' ? 'Study Groups' : 'Student Communities'} ({filtered.length})
        </Text>
        <TouchableOpacity
          onPress={() => setShowCreate(!showCreate)}
          style={[styles.smallPrimary, { backgroundColor: colors.primary }]}
        >
          <Plus size={14} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
            {showCreate ? 'Close' : 'Create'}
          </Text>
        </TouchableOpacity>
      </View>

      {showCreate && (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 10 }]}>
          <TextInput
            placeholder={mode === 'study-groups' ? 'Study Group Name (e.g. DSA Sprint)' : 'Community Name'}
            placeholderTextColor={colors.textMuted}
            value={newName}
            onChangeText={setNewName}
            style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
          />
          {mode === 'study-groups' && (
            <TextInput
              placeholder="Subject / Exam Goal"
              placeholderTextColor={colors.textMuted}
              value={newSubject}
              onChangeText={setNewSubject}
              style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginTop: 8 }]}
            />
          )}
          <TextInput
            placeholder="Group description & learning goals..."
            placeholderTextColor={colors.textMuted}
            value={newDesc}
            onChangeText={setNewDesc}
            multiline
            style={[styles.input, { height: 70, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginTop: 8 }]}
          />
          <TouchableOpacity
            onPress={() => setIsPrivate(!isPrivate)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}
          >
            {isPrivate ? <Lock size={14} color={colors.warning} /> : <Globe size={14} color={colors.primary} />}
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Visibility: {isPrivate ? 'Private (Approval Required)' : 'Public (Open Join)'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleCreate} style={[styles.btnFull, { backgroundColor: colors.primary, marginTop: 10 }]}>
            <Text style={styles.btnFullText}>Launch Group</Text>
          </TouchableOpacity>
        </View>
      )}

      {filtered.length === 0 ? (
        <Text style={{ color: colors.textMuted, textAlign: 'center', paddingVertical: 28 }}>
          No groups listed in this view yet. Create the first one above!
        </Text>
      ) : (
        filtered.map((g) => {
          const isMember = g.members.some((m) => m.studentId === currentUserId);
          const isPending = g.pendingMemberIds?.includes(currentUserId);
          const doneTasks = (g.tasks || []).filter((t) => t.completed).length;

          return (
            <View key={g.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 10 }, Shadows.card]}>
              <Image source={{ uri: g.coverImage }} style={styles.cover} resizeMode="cover" />
              <View style={{ marginTop: 10 }}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: colors.text, flex: 1 }]}>{g.name}</Text>
                  <TouchableOpacity
                    onPress={async () => {
                      const res = await communityApi.joinOrLeaveGroup(g.id, isMember, token, currentUserId);
                      onGroupUpdated(res.group);
                    }}
                    style={[
                      styles.smallPrimary,
                      { backgroundColor: isMember ? colors.surfaceElevated : isPending ? colors.warning : colors.primary },
                    ]}
                  >
                    <Text style={{ color: isMember ? colors.text : '#fff', fontSize: 11, fontWeight: '700' }}>
                      {isMember ? 'Joined (Leave)' : isPending ? 'Requested' : 'Join'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                  {g.category} {g.subject ? `· ${g.subject}` : ''} · {g.members.length} Members ·{' '}
                  {g.visibility === 'private' ? 'Private' : 'Public'}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 17 }}>
                  {g.description}
                </Text>

                {/* Study Group Interactive Tasks */}
                {isMember && (g.isStudyGroup || (g.tasks && g.tasks.length > 0)) && (
                  <View style={[styles.taskPanel, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderLight }]}>
                    <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginBottom: 4 }}>
                      Shared Study Tasks ({doneTasks}/{g.tasks?.length || 0})
                    </Text>
                    {(g.tasks || []).map((t) => (
                      <TouchableOpacity
                        key={t.id}
                        onPress={async () => {
                          const updated = await communityApi.toggleStudyTask(g.id, t.id, !t.completed, token, currentUserId);
                          onGroupUpdated(updated);
                        }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
                      >
                        <CheckCircle2 size={15} color={t.completed ? colors.success : colors.textMuted} />
                        <Text style={{ color: t.completed ? colors.textMuted : colors.text, fontSize: 12, textDecorationLine: t.completed ? 'line-through' : 'none' }}>
                          {t.title}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                      <TextInput
                        placeholder="Add shared study milestone..."
                        placeholderTextColor={colors.textMuted}
                        value={taskInputs[g.id] || ''}
                        onChangeText={(txt) => setTaskInputs((p) => ({ ...p, [g.id]: txt }))}
                        style={[styles.input, { flex: 1, height: 34, backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                      />
                      <TouchableOpacity
                        onPress={async () => {
                          const val = (taskInputs[g.id] || '').trim();
                          if (!val) return;
                          const updated = await communityApi.addStudyTask(g.id, val, token, currentUserId);
                          onGroupUpdated(updated);
                          setTaskInputs((p) => ({ ...p, [g.id]: '' }));
                        }}
                        style={[styles.smallPrimary, { backgroundColor: colors.primary }]}
                      >
                        <Plus size={14} color="#fff" />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );
};

// ============================================================================
// 2. PEOPLE / CONNECTIONS & DIRECT MESSAGING VIEW
// ============================================================================
export const ConnectionsAndMessagesView: React.FC<{
  subMode: 'people' | 'messages';
  currentUserId: string;
  userName: string;
  suggestions: Array<{ profile: PublicStudentProfile; score: number; reason: string }>;
  profiles: PublicStudentProfile[];
  followedIds: string[];
  token?: string | null;
  onOpenProfile: (p: PublicStudentProfile) => void;
  onToggleFollow: (targetId: string) => void;
}> = ({
  subMode,
  currentUserId,
  userName,
  suggestions,
  profiles,
  followedIds,
  token,
  onOpenProfile,
  onToggleFollow,
}) => {
  const { colors } = useTheme();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [msgText, setMsgText] = useState('');
  const [loadingChat, setLoadingChat] = useState(false);

  useEffect(() => {
    if (subMode !== 'messages') return;
    setLoadingChat(true);
    communityApi
      .getMessagingBootstrap(token, currentUserId)
      .then((res) => setConversations(res.conversations || []))
      .finally(() => setLoadingChat(false));
  }, [subMode, token, currentUserId]);

  const openChatThread = async (conv: ChatConversation) => {
    setActiveConv(conv);
    const list = await communityApi.getMessages(conv.id, token, currentUserId);
    setMessages(list);
  };

  const handleSend = async () => {
    if (!activeConv || !msgText.trim()) return;
    try {
      const sent = await communityApi.sendDirectMessage(
        activeConv.id,
        msgText.trim(),
        userName,
        token,
        currentUserId
      );
      setMessages((prev) => [...prev, sent]);
      setMsgText('');
    } catch (err: any) {
      Alert.alert('Message Error', err.message || 'Could not deliver message.');
    }
  };

  if (subMode === 'messages') {
    if (activeConv) {
      return (
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}>
            <TouchableOpacity onPress={() => setActiveConv(null)}>
              <ArrowLeft size={19} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{activeConv.title || 'Direct Conversation'}</Text>
          </View>
          <View style={{ minHeight: 200, paddingVertical: 10 }}>
            {messages.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 40 }}>
                No messages yet. Say hello safely inside KAMPUS!
              </Text>
            ) : (
              messages.map((m) => {
                const mine = m.senderId === currentUserId;
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.msgBubble,
                      {
                        alignSelf: mine ? 'flex-end' : 'flex-start',
                        backgroundColor: mine ? colors.primary : colors.surfaceElevated,
                      },
                    ]}
                  >
                    <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 13 }}>{m.text}</Text>
                  </View>
                );
              })
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <TextInput
              placeholder="Write direct message..."
              placeholderTextColor={colors.textMuted}
              value={msgText}
              onChangeText={setMsgText}
              style={[styles.input, { flex: 1, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
            />
            <TouchableOpacity onPress={handleSend} style={[styles.smallPrimary, { backgroundColor: colors.primary, paddingHorizontal: 14 }]}>
              <Send size={15} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return (
      <View>
        <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 10 }]}>Direct Messages</Text>
        {loadingChat ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : conversations.length === 0 ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', paddingVertical: 24 }]}>
            <MessageCircle size={32} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8, textAlign: 'center' }}>
              Tap Message on any scholar's profile below to initiate a private conversation.
            </Text>
          </View>
        ) : (
          conversations.map((conv) => (
            <TouchableOpacity
              key={conv.id}
              onPress={() => openChatThread(conv)}
              style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 8 }]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>{conv.title || 'Direct Conversation'}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
                {conv.lastMessagePreview || 'Tap to view messages'}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    );
  }

  // PEOPLE & SUGGESTED CONNECTIONS
  return (
    <View>
      <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 10 }]}>
        Suggested Connections ({suggestions.length})
      </Text>
      {suggestions.map(({ profile, reason }) => {
        const isFollowing = followedIds.includes(profile.id);
        return (
          <TouchableOpacity
            key={profile.id}
            onPress={() => onOpenProfile(profile)}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 10 }, Shadows.card]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Image source={{ uri: profile.avatarUrl }} style={{ width: 44, height: 44, borderRadius: 22 }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>{profile.name}</Text>
                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '600' }}>
                  {profile.course} · {profile.college}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>{reason}</Text>
              </View>
              <TouchableOpacity
                onPress={() => onToggleFollow(profile.id)}
                style={[styles.smallPrimary, { backgroundColor: isFollowing ? colors.surfaceElevated : colors.primary }]}
              >
                {isFollowing ? <UserCheck size={13} color={colors.text} /> : <UserPlus size={13} color="#fff" />}
                <Text style={{ color: isFollowing ? colors.text : '#fff', fontSize: 11, fontWeight: '700' }}>
                  {isFollowing ? 'Following' : 'Follow'}
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        );
      })}

      <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 12, marginBottom: 8 }]}>
        All Scholars ({profiles.length})
      </Text>
      {profiles.map((p) => (
        <TouchableOpacity
          key={p.id}
          onPress={() => onOpenProfile(p)}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 8 }]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={{ uri: p.avatarUrl }} style={{ width: 38, height: 38, borderRadius: 19 }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{p.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                {p.college} · {p.course}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  smallPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 12,
  },
  cover: {
    width: '100%',
    height: 110,
    borderRadius: BorderRadius.md,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 13,
  },
  btnFull: {
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFullText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  taskPanel: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: 10,
    marginTop: 10,
  },
  msgBubble: {
    maxWidth: '80%',
    borderRadius: BorderRadius.md,
    padding: 10,
    marginBottom: 8,
  },
});
