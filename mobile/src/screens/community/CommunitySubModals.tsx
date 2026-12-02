import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  ArrowLeft,
  CheckCircle2,
  Trash2,
  ThumbsUp,
  Send,
  Paperclip,
  Save,
  X,
  Lock,
  UserPlus,
  UserCheck,
  ShieldAlert,
  Ban,
  MessageCircle,
  Edit3,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { BorderRadius } from '../../theme/tokens';
import { communityApi } from '../../services/communityApi';
import { safeFormatRelative } from '../../utils/dateUtils';
import type {
  CommunityAttachment,
  CommunityGroup,
  CommunityPost,
  CommunityPostDraft,
  PostType,
  PublicStudentProfile,
  QuestionSubject,
} from '../../../../src/types/community';

// ============================================================================
// 1. POST COMPOSER MODAL (All 10 Post Types, Media, Poll, Code, Project, Event, Drafts)
// ============================================================================
export const PostComposerModal: React.FC<{
  visible: boolean;
  editingPost?: CommunityPost | null;
  communities: CommunityGroup[];
  drafts: CommunityPostDraft[];
  token?: string | null;
  userId?: string | null;
  userName?: string;
  userAvatar?: string;
  userCourse?: string;
  userCollege?: string;
  userSemester?: string;
  onClose: () => void;
  onPublished: (post: CommunityPost, isEdit: boolean) => void;
  onDraftSaved: (draft: CommunityPostDraft) => void;
}> = ({
  visible,
  editingPost,
  communities,
  drafts,
  token,
  userId,
  userName,
  userAvatar,
  userCourse,
  userCollege,
  userSemester,
  onClose,
  onPublished,
  onDraftSaved,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const topPadding =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44) + 8;

  const [postType, setPostType] = useState<PostType>(editingPost?.type || 'General Discussion');
  const [communityId, setCommunityId] = useState(
    editingPost?.communityId || communities[0]?.id || 'comm_tech_coding'
  );
  const [title, setTitle] = useState(editingPost?.title || '');
  const [content, setContent] = useState(editingPost?.content || '');
  const [subject, setSubject] = useState<QuestionSubject>(editingPost?.subject || 'Computer Science');
  const [tagsText, setTagsText] = useState(editingPost?.tags?.join(', ') || '');
  const [linkUrl, setLinkUrl] = useState(editingPost?.linkUrl || '');
  const [codeText, setCodeText] = useState(editingPost?.codeSnippet?.code || '');

  // Poll fields
  const [pollQuestion, setPollQuestion] = useState(editingPost?.poll?.question || '');
  const [pollOptsText, setPollOptsText] = useState('Option A, Option B, Option C');

  // Project fields
  const [projCat, setProjCat] = useState('Android Development');
  const [projSkills, setProjSkills] = useState('React Native, TypeScript');
  const [projGithub, setProjGithub] = useState('');

  // Event fields
  const [evVenue, setEvVenue] = useState('Campus Auditorium');
  const [evDate, setEvDate] = useState('');
  const [evMode, setEvMode] = useState<'Offline' | 'Online' | 'Hybrid'>('Offline');

  // Media upload
  const [attachment, setAttachment] = useState<CommunityAttachment | undefined>(editingPost?.attachment);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);

  useEffect(() => {
    if (editingPost) {
      setPostType(editingPost.type);
      setCommunityId(editingPost.communityId);
      setTitle(editingPost.title);
      setContent(editingPost.content);
      setTagsText(editingPost.tags.join(', '));
      setLinkUrl(editingPost.linkUrl || '');
      setAttachment(editingPost.attachment);
    } else {
      setTitle('');
      setContent('');
      setTagsText('');
      setLinkUrl('');
      setCodeText('');
      setAttachment(undefined);
    }
  }, [editingPost, visible]);

  const handleAttachMedia = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      if ((asset.size || 0) > 5 * 1024 * 1024) {
        Alert.alert('Too Large', 'Media attachments must be under 5 MB.');
        return;
      }
      setUploadingMedia(true);
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const base64Data: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(blob);
      });
      const uploaded = await communityApi.uploadMedia(
        {
          fileName: asset.name || `upload_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
          base64Data,
        },
        token,
        userId
      );
      setAttachment(uploaded);
    } catch (err: any) {
      Alert.alert('Upload Retry Needed', err.message || 'Could not upload media.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePublish = async () => {
    if (!title.trim() || !content.trim()) {
      Alert.alert('Required', 'Please enter both a post title and description.');
      return;
    }
    setPublishing(true);
    try {
      const parsedTags = tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingPost) {
        const updated = await communityApi.updatePost(
          editingPost.id,
          { title: title.trim(), content: content.trim(), tags: parsedTags, linkUrl: linkUrl.trim() || undefined },
          token,
          userId
        );
        onPublished(updated, true);
      } else {
        const created = await communityApi.createPost(
          {
            communityId,
            authorName: userName,
            authorAvatar: userAvatar,
            authorCourse: userCourse,
            authorCollege: userCollege,
            authorSemester: userSemester,
            type: postType,
            title: title.trim(),
            content: content.trim(),
            subject: postType === 'Ask a Question' ? subject : undefined,
            tags: parsedTags,
            linkUrl: linkUrl.trim() || undefined,
            codeSnippet: codeText.trim() ? { language: 'typescript', code: codeText.trim() } : undefined,
            attachment,
            hasPoll: postType === 'Poll',
            pollQuestion: postType === 'Poll' ? pollQuestion.trim() || title.trim() : undefined,
            pollOptions:
              postType === 'Poll'
                ? pollOptsText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                : undefined,
            projectDetails:
              postType === 'Project Showcase'
                ? {
                    category: projCat,
                    status: 'Looking for Teammates',
                    requiredSkills: projSkills.split(',').map((s) => s.trim()).filter(Boolean),
                    technologies: projSkills.split(',').map((s) => s.trim()).filter(Boolean),
                    githubUrl: projGithub.trim() || undefined,
                  }
                : undefined,
            eventDetails:
              postType === 'Event Announcement'
                ? {
                    eventName: title.trim(),
                    organizer: userName || 'Student Club',
                    college: userCollege || 'Campus',
                    date: evDate.trim() || 'Date via Link',
                    time: 'Check Details',
                    venue: evVenue.trim() || 'Campus',
                    mode: evMode,
                  }
                : undefined,
          },
          token,
          userId
        );
        onPublished(created, false);
      }
      onClose();
    } catch (err: any) {
      Alert.alert('Post Error', err.message || 'Unable to publish.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveDraft = async () => {
    try {
      const draft = await communityApi.saveDraft(
        {
          communityId,
          type: postType,
          title: title.trim() || 'Untitled Draft',
          content: content.trim(),
          tags: tagsText.split(',').map((s) => s.trim()).filter(Boolean),
        },
        token,
        userId
      );
      onDraftSaved(draft);
      Alert.alert('Draft Saved', 'Saved safely to your drafts.');
    } catch (err: any) {
      Alert.alert('Draft Error', err.message || 'Could not save draft.');
    }
  };

  const POST_TYPES: PostType[] = [
    'General Discussion',
    'Ask a Question',
    'Project Showcase',
    'Poll',
    'Event Announcement',
    'Study Notes',
    'Internship Experience',
    'Share an Achievement',
    'Share a Resource',
  ];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.topBar, { paddingTop: topPadding, backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
            <X size={21} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: colors.text }]}>
            {editingPost ? 'Edit Post' : 'Create Post'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity onPress={() => setPreviewMode(!previewMode)} style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                {previewMode ? 'Edit' : 'Preview'}
              </Text>
            </TouchableOpacity>
            {!editingPost && (
              <TouchableOpacity onPress={handleSaveDraft} style={{ padding: 6 }}>
                <Save size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {previewMode ? (
            <View style={[styles.previewBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginBottom: 4 }}>{postType}</Text>
              <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800', marginBottom: 8 }}>{title || 'Post Title'}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20 }}>{content || 'Post content...'}</Text>
            </View>
          ) : (
            <>
              {!editingPost && drafts.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  {drafts.slice(0, 4).map((d) => (
                    <TouchableOpacity
                      key={d.id}
                      onPress={() => {
                        setTitle(d.title);
                        setContent(d.content);
                        setPostType(d.type);
                      }}
                      style={[styles.chip, { backgroundColor: colors.primaryLight, marginRight: 6 }]}
                    >
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                        Load Draft: {d.title.slice(0, 18)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {!editingPost && (
                <>
                  <Text style={[styles.lbl, { color: colors.textSecondary }]}>Post Category / Type</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {POST_TYPES.map((pt) => (
                      <TouchableOpacity
                        key={pt}
                        onPress={() => setPostType(pt)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: postType === pt ? colors.primary : colors.surface,
                            borderColor: colors.border,
                            borderWidth: 1,
                            marginRight: 6,
                          },
                        ]}
                      >
                        <Text style={{ color: postType === pt ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                          {pt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  <Text style={[styles.lbl, { color: colors.textSecondary }]}>Publish in Community</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {communities.map((c) => (
                      <TouchableOpacity
                        key={c.id}
                        onPress={() => setCommunityId(c.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: communityId === c.id ? colors.primary : colors.surface,
                            borderColor: colors.border,
                            borderWidth: 1,
                            marginRight: 6,
                          },
                        ]}
                      >
                        <Text style={{ color: communityId === c.id ? '#fff' : colors.textSecondary, fontSize: 12 }}>
                          {c.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Headline / Title</Text>
              <TextInput
                placeholder="Write a clear, descriptive title..."
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={setTitle}
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              />

              <Text style={[styles.lbl, { color: colors.textSecondary, marginTop: 10 }]}>Description / Details</Text>
              <TextInput
                placeholder="Share insights, questions, notes, or collaboration details..."
                placeholderTextColor={colors.textMuted}
                value={content}
                onChangeText={setContent}
                multiline
                numberOfLines={5}
                style={[styles.input, { height: 110, textAlignVertical: 'top', paddingTop: 10, backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              />

              {postType === 'Ask a Question' && (
                <>
                  <Text style={[styles.lbl, { color: colors.textSecondary, marginTop: 10 }]}>Code Snippet (Optional)</Text>
                  <TextInput
                    placeholder="Paste clean code snippet here..."
                    placeholderTextColor={colors.textMuted}
                    value={codeText}
                    onChangeText={setCodeText}
                    multiline
                    style={[styles.input, { height: 74, fontFamily: 'monospace', backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
                  />
                </>
              )}

              {postType === 'Poll' && (
                <View style={[styles.subBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.lbl, { color: colors.primary }]}>Poll Configuration</Text>
                  <TextInput
                    placeholder="Poll Question"
                    placeholderTextColor={colors.textMuted}
                    value={pollQuestion}
                    onChangeText={setPollQuestion}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
                  />
                  <TextInput
                    placeholder="Comma-separated options (Option 1, Option 2, Option 3)"
                    placeholderTextColor={colors.textMuted}
                    value={pollOptsText}
                    onChangeText={setPollOptsText}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                  />
                </View>
              )}

              {postType === 'Project Showcase' && (
                <View style={[styles.subBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.lbl, { color: colors.primary }]}>Project Collaboration Details</Text>
                  <TextInput
                    placeholder="Category (e.g. Android Development, AI/ML)"
                    placeholderTextColor={colors.textMuted}
                    value={projCat}
                    onChangeText={setProjCat}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
                  />
                  <TextInput
                    placeholder="Required Skills (comma-separated)"
                    placeholderTextColor={colors.textMuted}
                    value={projSkills}
                    onChangeText={setProjSkills}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
                  />
                  <TextInput
                    placeholder="GitHub / Repo Link (optional https://...)"
                    placeholderTextColor={colors.textMuted}
                    value={projGithub}
                    onChangeText={setProjGithub}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                  />
                </View>
              )}

              {postType === 'Event Announcement' && (
                <View style={[styles.subBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Text style={[styles.lbl, { color: colors.primary }]}>Campus Event Metadata</Text>
                  <TextInput
                    placeholder="Venue / Link Description"
                    placeholderTextColor={colors.textMuted}
                    value={evVenue}
                    onChangeText={setEvVenue}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
                  />
                  <TextInput
                    placeholder="Event Date (e.g. Dec 15, 2026)"
                    placeholderTextColor={colors.textMuted}
                    value={evDate}
                    onChangeText={setEvDate}
                    style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text }]}
                  />
                </View>
              )}

              <Text style={[styles.lbl, { color: colors.textSecondary, marginTop: 10 }]}>Tags (comma-separated)</Text>
              <TextInput
                placeholder="#Algorithms, #Hackathon, #Notes"
                placeholderTextColor={colors.textMuted}
                value={tagsText}
                onChangeText={setTagsText}
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              />

              <Text style={[styles.lbl, { color: colors.textSecondary, marginTop: 10 }]}>External Resource Link (Optional)</Text>
              <TextInput
                placeholder="https://..."
                placeholderTextColor={colors.textMuted}
                value={linkUrl}
                onChangeText={setLinkUrl}
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              />

              <TouchableOpacity
                onPress={handleAttachMedia}
                disabled={uploadingMedia}
                style={[styles.attachBtn, { borderColor: colors.border, backgroundColor: colors.surface }]}
              >
                <Paperclip size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                  {uploadingMedia
                    ? 'Uploading media (<5 MB)...'
                    : attachment
                    ? `Attached: ${attachment.fileName}`
                    : 'Attach Image or PDF Document (<5 MB)'}
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            onPress={handlePublish}
            disabled={publishing}
            style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 18 }]}
          >
            {publishing ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Send size={16} color="#fff" />
                <Text style={styles.submitBtnText}>{editingPost ? 'Save Changes' : 'Publish to KAMPUS'}</Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
};

// ============================================================================
// 2. COMMENTS & Q&A THREAD MODAL (Add, Delete, Reply, Vote Answer, Accept Answer)
// ============================================================================
export const CommentsAndQaModal: React.FC<{
  visible: boolean;
  post: CommunityPost | null;
  currentUserId: string;
  userName: string;
  userAvatar: string;
  userCourse: string;
  token?: string | null;
  onClose: () => void;
  onPostUpdated: (updated: CommunityPost) => void;
}> = ({
  visible,
  post,
  currentUserId,
  userName,
  userAvatar,
  userCourse,
  token,
  onClose,
  onPostUpdated,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const topPadding =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44) + 8;

  const [inputText, setInputText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!post) return null;
  const isQa = post.type === 'Ask a Question';
  const isAuthor = post.authorId === currentUserId;

  const handleSubmit = async () => {
    if (!inputText.trim()) return;
    setSubmitting(true);
    try {
      if (isQa) {
        const ans = await communityApi.addAnswer(
          post.id,
          inputText.trim(),
          { authorName: userName, authorAvatar: userAvatar, authorCourse: userCourse },
          token,
          currentUserId
        );
        onPostUpdated({
          ...post,
          answers: [...(post.answers || []), ans],
          questionStatus: post.questionStatus === 'Solved' ? 'Solved' : 'Answered',
        });
      } else {
        const com = await communityApi.addComment(
          post.id,
          inputText.trim(),
          { authorName: userName, authorAvatar: userAvatar, authorCourse: userCourse },
          token,
          currentUserId
        );
        onPostUpdated({
          ...post,
          comments: [...(post.comments || []), com],
        });
      }
      setInputText('');
    } catch (err: any) {
      Alert.alert('Post Error', err.message || 'Could not post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.topBar, { paddingTop: topPadding, backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
            <ArrowLeft size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: colors.text, flex: 1, marginLeft: 8 }]} numberOfLines={1}>
            {isQa ? `Q&A (${post.answers.length} Answers)` : `Comments (${post.comments.length})`}
          </Text>
        </View>

        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
          <View style={[styles.previewBox, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 14 }]}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 4 }}>{post.title}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}>{post.content}</Text>
          </View>

          {isQa ? (
            (post.answers || []).length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginVertical: 24 }}>
                No answers yet. Contribute the first helpful academic answer below!
              </Text>
            ) : (
              post.answers.map((ans) => (
                <View
                  key={ans.id}
                  style={[
                    styles.previewBox,
                    {
                      backgroundColor: colors.surface,
                      borderColor: ans.isAccepted ? colors.success : colors.border,
                      borderWidth: ans.isAccepted ? 1.5 : 1,
                      marginBottom: 10,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{ans.authorName}</Text>
                    {ans.isAccepted && (
                      <Text style={{ color: colors.success, fontWeight: '800', fontSize: 11 }}>✓ Accepted Answer</Text>
                    )}
                  </View>
                  <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}>{ans.content}</Text>
                  <View style={{ flexDirection: 'row', gap: 14, marginTop: 8 }}>
                    <TouchableOpacity
                      onPress={async () => {
                        const updatedAns = await communityApi.voteAnswer(post.id, ans.id, token, currentUserId);
                        onPostUpdated({
                          ...post,
                          answers: post.answers.map((a) => (a.id === ans.id ? updatedAns : a)),
                        });
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <ThumbsUp size={13} color={colors.primary} />
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                        Helpful ({ans.upvoterIds.length})
                      </Text>
                    </TouchableOpacity>
                    {isAuthor && !ans.isAccepted && (
                      <TouchableOpacity
                        onPress={async () => {
                          const updatedPost = await communityApi.acceptAnswer(post.id, ans.id, token, currentUserId);
                          onPostUpdated(updatedPost);
                        }}
                      >
                        <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>Mark Accepted</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))
            )
          ) : (post.comments || []).length === 0 ? (
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginVertical: 24 }}>
              No comments yet. Start the discussion below.
            </Text>
          ) : (
            post.comments.map((c) => (
              <View key={c.id} style={[styles.previewBox, { backgroundColor: colors.surface, borderColor: colors.border, marginBottom: 8 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{c.authorName}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 10 }}>{safeFormatRelative(c.createdAt)}</Text>
                </View>
                <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>{c.content}</Text>
                {c.authorId === currentUserId && (
                  <TouchableOpacity
                    onPress={async () => {
                      await communityApi.deleteComment(post.id, c.id, token, currentUserId);
                      onPostUpdated({ ...post, comments: post.comments.filter((x) => x.id !== c.id) });
                    }}
                    style={{ marginTop: 6, alignSelf: 'flex-end' }}
                  >
                    <Text style={{ color: colors.error, fontSize: 11, fontWeight: '700' }}>Delete</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </ScrollView>

        <View style={[styles.replyBar, { backgroundColor: colors.surface, borderTopColor: colors.borderLight }]}>
          <TextInput
            placeholder={isQa ? 'Write a detailed solution or explanation...' : 'Write a thoughtful comment...'}
            placeholderTextColor={colors.textMuted}
            value={inputText}
            onChangeText={setInputText}
            style={[styles.replyInput, { backgroundColor: colors.surfaceElevated, color: colors.text }]}
          />
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={submitting || !inputText.trim()}
            style={[styles.replySend, { backgroundColor: colors.primary }]}
          >
            <Send size={16} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

// ============================================================================
// 3. STUDENT PROFILE MODAL (View, Edit Own, Privacy Settings, Follow, Block)
// ============================================================================
export const StudentProfileModal: React.FC<{
  visible: boolean;
  profile: PublicStudentProfile | null;
  currentUserId: string;
  isFollowing: boolean;
  isBlocked: boolean;
  token?: string | null;
  onClose: () => void;
  onProfileUpdated: (p: PublicStudentProfile) => void;
  onToggleFollow: (id: string) => void;
  onToggleBlock: (id: string) => void;
  onStartDirectChat: (id: string) => void;
}> = ({
  visible,
  profile,
  currentUserId,
  isFollowing,
  isBlocked,
  token,
  onClose,
  onProfileUpdated,
  onToggleFollow,
  onToggleBlock,
  onStartDirectChat,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const topPadding =
    Math.max(insets.top, Platform.OS === 'android' ? RNStatusBar.currentHeight || 28 : 44) + 8;

  const [editing, setEditing] = useState(false);
  const [bio, setBio] = useState(profile?.intro || '');
  const [college, setCollege] = useState(profile?.college || '');
  const [course, setCourse] = useState(profile?.course || '');
  const [skillsText, setSkillsText] = useState(profile?.skills?.join(', ') || '');
  const [privacy, setPrivacy] = useState<'public' | 'private' | 'restricted'>(profile?.privacy || 'public');

  useEffect(() => {
    if (profile) {
      setBio(profile.intro || '');
      setCollege(profile.college || '');
      setCourse(profile.course || '');
      setSkillsText((profile.skills || []).join(', '));
      setPrivacy(profile.privacy || 'public');
    }
    setEditing(false);
  }, [profile, visible]);

  if (!profile) return null;
  const isMe = profile.id === currentUserId;

  const handleSave = async () => {
    try {
      const updated = await communityApi.updateProfile(
        {
          intro: bio.trim(),
          college: college.trim(),
          course: course.trim(),
          skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
          privacy,
        },
        token,
        currentUserId
      );
      onProfileUpdated(updated);
      setEditing(false);
    } catch (err: any) {
      Alert.alert('Save Error', err.message || 'Could not update profile.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.topBar, { paddingTop: topPadding, backgroundColor: colors.surface, borderBottomColor: colors.borderLight }]}>
          <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
            <ArrowLeft size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: colors.text, flex: 1, marginLeft: 8 }]}>
            {isMe ? 'My Student Profile' : profile.name}
          </Text>
          {isMe && (
            <TouchableOpacity onPress={() => setEditing(!editing)} style={{ padding: 6 }}>
              <Edit3 size={18} color={colors.primary} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <View style={[styles.previewBox, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}>
            <Image source={{ uri: profile.avatarUrl }} style={{ width: 78, height: 78, borderRadius: 39, marginBottom: 10 }} />
            <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>{profile.name}</Text>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
              {profile.course} · {profile.college} ({profile.semester})
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
              Visibility: {(profile.privacy || 'public').toUpperCase()} · {profile.followerIds?.length || 0} Followers
            </Text>
          </View>

          {!isMe && (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <TouchableOpacity
                onPress={() => onToggleFollow(profile.id)}
                style={[styles.submitBtn, { flex: 1, backgroundColor: isFollowing ? colors.surfaceElevated : colors.primary }]}
              >
                {isFollowing ? <UserCheck size={16} color={colors.text} /> : <UserPlus size={16} color="#fff" />}
                <Text style={{ color: isFollowing ? colors.text : '#fff', fontWeight: '700', fontSize: 13 }}>
                  {isFollowing ? 'Following' : profile.privacy === 'private' ? 'Request Follow' : 'Follow'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  onClose();
                  onStartDirectChat(profile.id);
                }}
                style={[styles.submitBtn, { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}
              >
                <MessageCircle size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>Message</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => onToggleBlock(profile.id)}
                style={[styles.submitBtn, { width: 46, backgroundColor: isBlocked ? colors.error : colors.surface, borderWidth: 1, borderColor: colors.border }]}
              >
                <Ban size={16} color={isBlocked ? '#fff' : colors.error} />
              </TouchableOpacity>
            </View>
          )}

          {editing ? (
            <View style={[styles.previewBox, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 14 }]}>
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Bio / Introduction</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                multiline
                style={[styles.input, { height: 76, backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
              />
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>College / Institution</Text>
              <TextInput
                value={college}
                onChangeText={setCollege}
                style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
              />
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Course / Stream</Text>
              <TextInput
                value={course}
                onChangeText={setCourse}
                style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
              />
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Skills (comma-separated)</Text>
              <TextInput
                value={skillsText}
                onChangeText={setSkillsText}
                style={[styles.input, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, color: colors.text, marginBottom: 8 }]}
              />
              <Text style={[styles.lbl, { color: colors.textSecondary }]}>Profile Privacy</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginVertical: 6 }}>
                {(['public', 'private', 'restricted'] as const).map((pv) => (
                  <TouchableOpacity
                    key={pv}
                    onPress={() => setPrivacy(pv)}
                    style={[styles.chip, { backgroundColor: privacy === pv ? colors.primary : colors.surfaceElevated }]}
                  >
                    <Text style={{ color: privacy === pv ? '#fff' : colors.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {pv}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity onPress={handleSave} style={[styles.submitBtn, { backgroundColor: colors.primary, marginTop: 10 }]}>
                <Text style={styles.submitBtnText}>Save Profile Changes</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.previewBox, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 14 }]}>
              <Text style={[styles.lbl, { color: colors.textMuted }]}>ABOUT</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 4 }}>
                {profile.intro || 'No bio added yet.'}
              </Text>
              {(profile.skills?.length || 0) > 0 && (
                <>
                  <Text style={[styles.lbl, { color: colors.textMuted, marginTop: 12 }]}>SKILLS</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {profile.skills!.map((s) => (
                      <View key={s} style={[styles.chip, { backgroundColor: colors.primaryLight }]}>
                        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>{s}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  topTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  previewBox: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 14,
  },
  lbl: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 13,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  subBox: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: 12,
    marginTop: 12,
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: 12,
  },
  submitBtn: {
    height: 42,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  replyBar: {
    flexDirection: 'row',
    padding: 10,
    gap: 8,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  replyInput: {
    flex: 1,
    height: 40,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 14,
    fontSize: 13,
  },
  replySend: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
