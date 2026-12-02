import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Share,
  Linking,
  Alert,
} from 'react-native';
import {
  Heart,
  MessageSquare,
  Share2,
  Bookmark,
  MoreHorizontal,
  CheckCircle2,
  Code2,
  Users,
  Calendar,
  MapPin,
  ExternalLink,
  Flag,
  Trash2,
  Edit3,
  EyeOff,
  Award,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { BorderRadius, Shadows } from '../../theme/tokens';
import { safeFormatRelative } from '../../utils/dateUtils';
import type { CommunityPost } from '../../../../src/types/community';

interface CommunityPostCardProps {
  post: CommunityPost;
  currentUserId: string;
  isSaved: boolean;
  onPressAuthor: (authorId: string) => void;
  onReact: (postId: string, reaction?: 'like' | 'celebrate' | 'insightful') => void;
  onToggleSave: (postId: string) => void;
  onOpenComments: (post: CommunityPost) => void;
  onVotePoll: (postId: string, optionId: string) => void;
  onRequestCollab: (post: CommunityPost) => void;
  onRespondCollab: (postId: string, reqUserId: string, status: 'Accepted' | 'Rejected') => void;
  onToggleEvent: (postId: string, isRegistered: boolean) => void;
  onEditPost: (post: CommunityPost) => void;
  onDeletePost: (postId: string) => void;
  onHidePost: (postId: string) => void;
  onReportPost: (post: CommunityPost) => void;
  onFollowTopic?: (tag: string) => void;
}

export const CommunityPostCard: React.FC<CommunityPostCardProps> = ({
  post,
  currentUserId,
  isSaved,
  onPressAuthor,
  onReact,
  onToggleSave,
  onOpenComments,
  onVotePoll,
  onRequestCollab,
  onRespondCollab,
  onToggleEvent,
  onEditPost,
  onDeletePost,
  onHidePost,
  onReportPost,
  onFollowTopic,
}) => {
  const { colors, isDark } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const isLiked = (post.upvoterIds || []).includes(currentUserId);
  const isOwner = post.authorId === currentUserId;
  const totalCommentsAndAnswers = (post.comments?.length || 0) + (post.answers?.length || 0);

  const totalPollVotes = post.poll
    ? post.poll.options.reduce((acc, opt) => acc + (opt.voterIds?.length || 0), 0)
    : 0;

  const isEventRegistered = Boolean(post.eventDetails?.attendeeIds?.includes(currentUserId));
  const hasRequestedCollab = Boolean(
    post.projectDetails?.collaborationRequests?.some((r) => r.userId === currentUserId)
  );

  const handleShare = async () => {
    try {
      await Share.share({
        title: post.title,
        message: `${post.title}\n\nBy ${post.authorName} (${post.authorCollege || 'KAMPUS'}) · ${post.type}\n\n${post.content.slice(0, 180)}...\n\nhttps://kampus.edu/community/post/${post.id}`,
      });
    } catch {}
  };

  const openUrl = (url?: string) => {
    if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
      Linking.openURL(url).catch(() => Alert.alert('Link Error', url));
    }
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        Shadows.card,
      ]}
    >
      {/* Author Header */}
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => onPressAuthor(post.authorId)} style={styles.authorLeft}>
          <Image source={{ uri: post.authorAvatar }} style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.authorName, { color: colors.text }]} numberOfLines={1}>
              {post.authorName}
            </Text>
            <Text style={[styles.authorMeta, { color: colors.textMuted }]} numberOfLines={1}>
              {post.authorCollege ? `${post.authorCollege} · ` : ''}
              {post.authorCourse} · {safeFormatRelative(post.createdAt)}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.typeBadge, { backgroundColor: colors.primaryLight }]}>
          <Text style={[styles.typeBadgeText, { color: colors.primary }]}>{post.type}</Text>
        </View>

        <TouchableOpacity
          onPress={() => setMenuOpen(!menuOpen)}
          style={styles.moreBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <MoreHorizontal size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* More Context Action Strip */}
      {menuOpen && (
        <View style={[styles.contextMenu, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          {isOwner && (
            <>
              <TouchableOpacity
                onPress={() => {
                  setMenuOpen(false);
                  onEditPost(post);
                }}
                style={styles.menuItem}
              >
                <Edit3 size={14} color={colors.primary} />
                <Text style={[styles.menuText, { color: colors.text }]}>Edit Post</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMenuOpen(false);
                  onDeletePost(post.id);
                }}
                style={styles.menuItem}
              >
                <Trash2 size={14} color={colors.error} />
                <Text style={[styles.menuText, { color: colors.error }]}>Delete Post</Text>
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity
            onPress={() => {
              setMenuOpen(false);
              onHidePost(post.id);
            }}
            style={styles.menuItem}
          >
            <EyeOff size={14} color={colors.textSecondary} />
            <Text style={[styles.menuText, { color: colors.text }]}>Hide Post</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setMenuOpen(false);
              onReportPost(post);
            }}
            style={styles.menuItem}
          >
            <Flag size={14} color={colors.warning} />
            <Text style={[styles.menuText, { color: colors.text }]}>Report</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Title & Body */}
      <Text style={[styles.title, { color: colors.text }]}>{post.title}</Text>
      <Text style={[styles.content, { color: colors.textSecondary }]}>{post.content}</Text>

      {/* Question Status Pill */}
      {post.type === 'Ask a Question' && (
        <View style={styles.qaMetaRow}>
          {post.subject && (
            <View style={[styles.pill, { backgroundColor: colors.surfaceElevated }]}>
              <Text style={[styles.pillTxt, { color: colors.textSecondary }]}>{post.subject}</Text>
            </View>
          )}
          <View
            style={[
              styles.pill,
              {
                backgroundColor:
                  post.questionStatus === 'Solved' ? 'rgba(16, 185, 129, 0.16)' : colors.surfaceElevated,
              },
            ]}
          >
            <CheckCircle2
              size={12}
              color={post.questionStatus === 'Solved' ? colors.success : colors.textMuted}
            />
            <Text
              style={[
                styles.pillTxt,
                { color: post.questionStatus === 'Solved' ? colors.success : colors.textMuted },
              ]}
            >
              {post.questionStatus || (post.answers.length > 0 ? 'Answered' : 'Unanswered')} ·{' '}
              {post.answers.length} Answers
            </Text>
          </View>
        </View>
      )}

      {/* Optional Code Snippet */}
      {post.codeSnippet?.code ? (
        <View style={[styles.codeBox, { backgroundColor: isDark ? '#0D131F' : '#092653' }]}>
          <View style={styles.codeHeader}>
            <Code2 size={12} color="#F7941D" />
            <Text style={styles.codeLang}>{post.codeSnippet.language || 'code'}</Text>
          </View>
          <Text style={styles.codeText}>{post.codeSnippet.code}</Text>
        </View>
      ) : null}

      {/* Image Media Attachment */}
      {post.attachment?.kind === 'image' && post.attachment.dataUrl ? (
        <Image
          source={{ uri: post.attachment.dataUrl }}
          style={styles.attachmentImg}
          resizeMode="cover"
        />
      ) : null}

      {/* Link Attachment */}
      {post.linkUrl ? (
        <TouchableOpacity
          onPress={() => openUrl(post.linkUrl)}
          style={[styles.linkBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
        >
          <ExternalLink size={14} color={colors.primary} />
          <Text style={[styles.linkTxt, { color: colors.primary }]} numberOfLines={1}>
            {post.linkUrl}
          </Text>
        </TouchableOpacity>
      ) : null}

      {/* Interactive Poll Block */}
      {post.poll && (
        <View style={[styles.featureBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <Text style={[styles.featureTitle, { color: colors.text }]}>{post.poll.question}</Text>
          {post.poll.options.map((opt) => {
            const votes = opt.voterIds?.length || 0;
            const pct = totalPollVotes > 0 ? Math.round((votes / totalPollVotes) * 100) : 0;
            const myVote = opt.voterIds?.includes(currentUserId);
            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => onVotePoll(post.id, opt.id)}
                disabled={post.poll?.isClosed}
                style={[
                  styles.pollOption,
                  {
                    borderColor: myVote ? colors.primary : colors.border,
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                <View
                  style={[
                    styles.pollFill,
                    {
                      width: `${pct}%`,
                      backgroundColor: myVote ? colors.primary + '25' : colors.borderLight,
                    },
                  ]}
                />
                <View style={styles.pollLabelRow}>
                  <Text style={[styles.pollLabel, { color: colors.text }]}>
                    {myVote ? '✓ ' : ''}
                    {opt.label}
                  </Text>
                  <Text style={[styles.pollPct, { color: myVote ? colors.primary : colors.textMuted }]}>
                    {pct}% ({votes})
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
          <Text style={[styles.pollFooter, { color: colors.textMuted }]}>
            {totalPollVotes} votes {post.poll.isClosed ? '· Poll Closed' : '· Tap option to vote'}
          </Text>
        </View>
      )}

      {/* Project Collaboration Showcase Block */}
      {post.projectDetails && (
        <View style={[styles.featureBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.featureTitle, { color: colors.text }]}>
              {post.projectDetails.category}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: colors.primary + '20' }]}>
              <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '700' }}>
                {post.projectDetails.status}
              </Text>
            </View>
          </View>
          {post.projectDetails.requiredSkills.length > 0 && (
            <Text style={{ color: colors.textSecondary, fontSize: 11, marginTop: 4 }}>
              Skills Needed: {post.projectDetails.requiredSkills.join(', ')}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            {post.projectDetails.githubUrl && (
              <TouchableOpacity
                onPress={() => openUrl(post.projectDetails?.githubUrl)}
                style={[styles.smallBtn, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>GitHub ↗</Text>
              </TouchableOpacity>
            )}
            {!isOwner && post.projectDetails.status === 'Looking for Teammates' && (
              <TouchableOpacity
                onPress={() => onRequestCollab(post)}
                disabled={hasRequestedCollab}
                style={[
                  styles.smallBtnPrimary,
                  { backgroundColor: hasRequestedCollab ? colors.success : colors.primary },
                ]}
              >
                <Users size={12} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>
                  {hasRequestedCollab ? 'Requested' : 'Request Collaboration'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Owner View: Pending Collaboration Requests */}
          {isOwner && post.projectDetails.collaborationRequests.length > 0 && (
            <View style={{ marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textSecondary }}>
                Collaboration Requests ({post.projectDetails.collaborationRequests.length})
              </Text>
              {post.projectDetails.collaborationRequests.map((req) => (
                <View key={req.userId} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
                  <Text style={{ fontSize: 11, color: colors.text, flex: 1 }}>
                    {req.userName} ({req.status})
                  </Text>
                  {req.status === 'Pending' && (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity onPress={() => onRespondCollab(post.id, req.userId, 'Accepted')}>
                        <Text style={{ color: colors.success, fontSize: 11, fontWeight: '700' }}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => onRespondCollab(post.id, req.userId, 'Rejected')}>
                        <Text style={{ color: colors.error, fontSize: 11, fontWeight: '700' }}>Reject</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Event Details Block */}
      {post.eventDetails && (
        <View style={[styles.featureBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <Text style={[styles.featureTitle, { color: colors.text }]}>{post.eventDetails.eventName}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Calendar size={12} color={colors.primary} />
            <Text style={{ color: colors.textSecondary, fontSize: 11 }}>
              {post.eventDetails.date} · {post.eventDetails.time} ({post.eventDetails.mode})
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
            <MapPin size={12} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>
              {post.eventDetails.venue} · {post.eventDetails.attendeeIds.length} Registered
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => onToggleEvent(post.id, isEventRegistered)}
            style={[
              styles.smallBtnPrimary,
              { backgroundColor: isEventRegistered ? colors.success : colors.primary, marginTop: 8, alignSelf: 'flex-start' },
            ]}
          >
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>
              {isEventRegistered ? '✓ Registered (Tap to Cancel)' : 'Register Interest'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Hashtags */}
      {post.tags && post.tags.length > 0 && (
        <View style={styles.tagsRow}>
          {post.tags.map((t, i) => (
            <TouchableOpacity key={i} onPress={() => onFollowTopic && onFollowTopic(t)}>
              <Text style={[styles.tagTxt, { color: colors.primary }]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Action Footer */}
      <View style={[styles.footerRow, { borderTopColor: colors.borderLight }]}>
        <TouchableOpacity onPress={() => onReact(post.id, 'like')} style={styles.actionBtn}>
          <Heart
            size={17}
            color={isLiked ? colors.error : colors.textMuted}
            fill={isLiked ? colors.error : 'transparent'}
          />
          <Text style={[styles.actionTxt, { color: isLiked ? colors.error : colors.textSecondary }]}>
            {post.upvoterIds.length}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => onOpenComments(post)} style={styles.actionBtn}>
          <MessageSquare size={17} color={colors.textMuted} />
          <Text style={[styles.actionTxt, { color: colors.textSecondary }]}>
            {totalCommentsAndAnswers} {post.type === 'Ask a Question' ? 'Answers' : 'Comments'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => onToggleSave(post.id)} style={styles.actionBtn}>
          <Bookmark
            size={17}
            color={isSaved ? colors.primary : colors.textMuted}
            fill={isSaved ? colors.primary : 'transparent'}
          />
        </TouchableOpacity>

        <TouchableOpacity onPress={handleShare} style={styles.actionBtn}>
          <Share2 size={17} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  authorLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  authorName: {
    fontSize: 14,
    fontWeight: '700',
  },
  authorMeta: {
    fontSize: 11,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginLeft: 6,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  moreBtn: {
    marginLeft: 8,
    padding: 4,
  },
  contextMenu: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: 8,
    marginBottom: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
  },
  menuText: {
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
    lineHeight: 21,
  },
  content: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 8,
  },
  qaMetaRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  pillTxt: {
    fontSize: 11,
    fontWeight: '600',
  },
  codeBox: {
    borderRadius: BorderRadius.md,
    padding: 10,
    marginBottom: 8,
  },
  codeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  codeLang: {
    color: '#F7941D',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  codeText: {
    color: '#e2e8f0',
    fontSize: 11,
    fontFamily: 'monospace',
  },
  attachmentImg: {
    width: '100%',
    height: 180,
    borderRadius: BorderRadius.md,
    marginBottom: 8,
  },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: 8,
  },
  linkTxt: {
    fontSize: 12,
    flex: 1,
  },
  featureBox: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: 10,
    marginBottom: 8,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  pollOption: {
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    marginTop: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  pollFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  pollLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pollLabel: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  pollPct: {
    fontSize: 11,
    fontWeight: '700',
  },
  pollFooter: {
    fontSize: 10,
    marginTop: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  smallBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  tagTxt: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  actionTxt: {
    fontSize: 12,
    fontWeight: '600',
  },
});
