"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import {
  ArrowLeft,
  BellOff,
  BellRing,
  Calculator,
  Check,
  CheckCheck,
  CornerUpLeft,
  Flame,
  Gamepad2,
  Grid,
  Hash,
  KeyRound,
  ListOrdered,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Mic,
  Paperclip,
  Pin,
  PlayCircle,
  Plus,
  Search,
  Send,
  Square,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { useModuleGate } from "@/hooks/useEntitlements";
import { communitiesApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError, WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";

type ChatGameKey =
  | "BATTLE"
  | "SPEED_MATH"
  | "MEMORY_MATCH"
  | "CONCEPT_SCRAMBLE"
  | "ORDER_IT"
  | "TRUE_FALSE"
  | "ARCADE";

interface ChatGameItem {
  key: ChatGameKey;
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CHAT_GAMES_CATALOG: ChatGameItem[] = [
  {
    key: "BATTLE",
    title: "1v1 Live Quiz Duel",
    subtitle: "Real-time head-to-head match with shared Room PIN",
    badge: "MULTIPLAYER",
    color: "#ec4899",
    route: "/games/battle",
    icon: Zap,
  },
  {
    key: "SPEED_MATH",
    title: "Speed Math & Formulas",
    subtitle: "60-second rapid mental math & physics sprint",
    badge: "60S BLITZ",
    color: "#10b981",
    route: "/games/speedMath",
    icon: Calculator,
  },
  {
    key: "MEMORY_MATCH",
    title: "Flashcard Memory Match",
    subtitle: "Flip and pair academic terms for combo XP",
    badge: "SOLO BRAIN",
    color: "#6366f1",
    route: "/games/memoryMatch",
    icon: Grid,
  },
  {
    key: "CONCEPT_SCRAMBLE",
    title: "Concept Scramble",
    subtitle: "Unscramble key academic concepts with lifelines",
    badge: "PUZZLE",
    color: "#f59e0b",
    route: "/games/conceptScramble",
    icon: KeyRound,
  },
  {
    key: "ORDER_IT",
    title: "Order It",
    subtitle: "Arrange processes or historical events in order",
    badge: "SEQUENCE",
    color: "#8b5cf6",
    route: "/games/orderIt",
    icon: ListOrdered,
  },
  {
    key: "TRUE_FALSE",
    title: "True / False Blitz",
    subtitle: "Fast-paced rapid fact checking streak challenge",
    badge: "STREAK",
    color: "#f43f5e",
    route: "/games/trueFalse",
    icon: Flame,
  },
  {
    key: "ARCADE",
    title: "Open Educative Games Arcade",
    subtitle: "Browse leaderboards, group battles & all challenges",
    badge: "ALL GAMES",
    color: "#4f46e5",
    route: "/games",
    icon: Gamepad2,
  },
];

const QUICK_REACTIONS = ["👍", "🔥", "❤️", "💡", "👏"];

function MessageStatusTick({
  isDm,
  readAt,
  deliveredAt,
  onAccent = true,
}: {
  isDm: boolean;
  readAt?: string | null;
  deliveredAt?: string | null;
  onAccent?: boolean;
}) {
  if (!isDm) {
    return (
      <span title="Sent" className="inline-flex items-center">
        <Check
          className={`h-3.5 w-3.5 ${onAccent ? "text-white/75" : "text-slate-400"}`}
        />
      </span>
    );
  }
  if (readAt) {
    return (
      <span title="Seen" className="inline-flex items-center">
        <CheckCheck
          className={`h-3.5 w-3.5 ${onAccent ? "text-sky-300" : "text-sky-500"}`}
        />
      </span>
    );
  }
  if (deliveredAt) {
    return (
      <span title="Delivered" className="inline-flex items-center">
        <CheckCheck
          className={`h-3.5 w-3.5 ${onAccent ? "text-white/75" : "text-slate-400"}`}
        />
      </span>
    );
  }
  return (
    <span title="Sent" className="inline-flex items-center">
      <Check
        className={`h-3.5 w-3.5 ${onAccent ? "text-white/75" : "text-slate-400"}`}
      />
    </span>
  );
}

function CommunitiesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const user = useWebAuthStore((s) => s.user);
  const { isModuleLocked, guardModule } = useModuleGate();
  const commLocked = isModuleLocked("STUDY_COMMUNITIES");
  const requireCommunitiesAccess = (actionLabel = "Communities & DMs") =>
    guardModule("STUDY_COMMUNITIES", actionLabel);
  const isIndependent = !user?.schoolId;
  const [isGamePickerOpen, setIsGamePickerOpen] = useState(false);
  const [sendingGameInvite, setSendingGameInvite] = useState<string | null>(null);

  const paramTab = searchParams.get("tab");
  const paramDmId = searchParams.get("dmId");
  const paramChannelId = searchParams.get("channelId");

  const [zone, setZone] = useState<"MY_CAMPUS" | "CROSS_SCHOOL" | "DMS" | "PEERS">(() =>
    paramTab === "DMS" || paramDmId ? "DMS" : isIndependent ? "CROSS_SCHOOL" : "MY_CAMPUS",
  );
  const [activeChannelId, setActiveChannelId] = useState<string | null>(paramChannelId);
  const [activeDmId, setActiveDmId] = useState<string | null>(paramDmId);
  const [msgInput, setMsgInput] = useState("");
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [channelSearch, setChannelSearch] = useState("");
  const [peerSearch, setPeerSearch] = useState("");
  const [peerScope, setPeerScope] = useState<"ALL" | "MY_CAMPUS" | "OTHER_SCHOOLS">("ALL");
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [typingBanner, setTypingBanner] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<any | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  // Action loading states
  const [joiningCommId, setJoiningCommId] = useState<string | null>(null);
  const [mutingCommId, setMutingCommId] = useState<string | null>(null);
  const [leavingCommId, setLeavingCommId] = useState<string | null>(null);
  const [joiningByCode, setJoiningByCode] = useState(false);
  const [startingDmUserId, setStartingDmUserId] = useState<string | null>(null);
  const [sendingText, setSendingText] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // Create Community & Channel Modals
  const [createCommOpen, setCreateCommOpen] = useState(false);
  const [newCommName, setNewCommName] = useState("");
  const [newCommDesc, setNewCommDesc] = useState("");
  const [newCommZone, setNewCommZone] = useState<"MY_CAMPUS" | "CROSS_SCHOOL">(
    isIndependent ? "CROSS_SCHOOL" : "MY_CAMPUS",
  );
  const [creatingComm, setCreatingComm] = useState(false);

  useEffect(() => {
    if (isIndependent && zone === "MY_CAMPUS") {
      setZone("CROSS_SCHOOL");
    }
    if (isIndependent && newCommZone === "MY_CAMPUS") {
      setNewCommZone("CROSS_SCHOOL");
    }
    if (isIndependent && peerScope === "MY_CAMPUS") {
      setPeerScope("ALL");
    }
  }, [isIndependent, zone, newCommZone, peerScope]);

  const [createChanForComm, setCreateChanForComm] = useState<any | null>(null);
  const [newChanName, setNewChanName] = useState("");
  const [newChanDesc, setNewChanDesc] = useState("");
  const [creatingChan, setCreatingChan] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeChannelRef = useRef<string | null>(activeChannelId);
  const activeDmRef = useRef<string | null>(activeDmId);
  const zoneRef = useRef(zone);

  activeChannelRef.current = activeChannelId;
  activeDmRef.current = activeDmId;
  zoneRef.current = zone;

  // Sync deep link URL parameter changes (e.g. clicking another notification while already on Communities)
  useEffect(() => {
    if (paramDmId) {
      setZone("DMS");
      setActiveDmId(paramDmId);
      setActiveChannelId(null);
    } else if (paramChannelId) {
      setZone(isIndependent ? "CROSS_SCHOOL" : "MY_CAMPUS");
      setActiveChannelId(paramChannelId);
      setActiveDmId(null);
    } else if (paramTab === "DMS") {
      setZone("DMS");
    }
  }, [paramTab, paramDmId, paramChannelId, isIndependent]);

  const isChannelZone = zone === "MY_CAMPUS" || zone === "CROSS_SCHOOL";
  // Poll only as a fallback while the /communities socket is down.
  const [socketConnected, setSocketConnected] = useState(false);

  const { data: hub, refetch: refetchHub } = useQuery({
    queryKey: ["web", "communities", "hub"],
    queryFn: () => communitiesApi.hub(),
    refetchInterval: socketConnected ? false : 20_000,
  });

  // Always keep DMs loaded so unread counter & live incoming DM badges work even while on Channels tab
  const { data: dms = [], refetch: refetchDms } = useQuery({
    queryKey: ["web", "communities", "dms"],
    queryFn: () => communitiesApi.listDms(),
    refetchInterval: socketConnected ? false : 20_000,
  });

  const { data: peers = [] } = useQuery({
    queryKey: ["web", "communities", "peers", peerSearch, peerScope],
    queryFn: () => communitiesApi.discoverPeers(peerSearch || undefined, peerScope),
    enabled: zone === "PEERS",
  });

  const { data: channelData, refetch: refetchChannelMsgs } = useQuery({
    queryKey: ["web", "communities", "channel", activeChannelId],
    queryFn: () => communitiesApi.getChannelMessages(activeChannelId!),
    enabled: Boolean(activeChannelId && isChannelZone),
  });

  const { data: dmData, refetch: refetchDmMsgs } = useQuery({
    queryKey: ["web", "communities", "dm", activeDmId],
    queryFn: () => communitiesApi.getDmMessages(activeDmId!),
    enabled: Boolean(activeDmId && zone === "DMS"),
  });

  // Real-time Socket.IO connection to /communities namespace
  useEffect(() => {
    if (!accessToken) return;
    const socket = io(`${WEB_WS_BASE_URL}/communities`, {
      auth: { token: `Bearer ${accessToken}` },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      setSocketConnected(true);
      if (activeChannelRef.current) {
        socket.emit("join:channel", { channelId: activeChannelRef.current });
        socket.emit("channel:read", { channelId: activeChannelRef.current });
      }
      if (activeDmRef.current) {
        socket.emit("join:dm", { conversationId: activeDmRef.current });
        socket.emit("dm:read", { conversationId: activeDmRef.current });
      }
    });

    socket.on("community:message:new", (payload: { channelId?: string; message?: any }) => {
      const chId = payload?.channelId;
      const incoming = payload?.message;
      const isViewingThis =
        (zoneRef.current === "MY_CAMPUS" || zoneRef.current === "CROSS_SCHOOL") &&
        chId &&
        activeChannelRef.current === chId;

      if (isViewingThis) {
        void refetchChannelMsgs();
        socket.emit("channel:read", { channelId: chId });
      } else if (chId && incoming?.senderId !== user?.id) {
        // Optimistically bump unread & message totals in sidebar cache right away
        queryClient.setQueryData(["web", "communities", "hub"], (old: any) => {
          if (!old) return old;
          const bump = (list: any[]) =>
            (list || []).map((c: any) => ({
              ...c,
              unreadCount: (c.channels || []).some((ch: any) => ch.id === chId)
                ? (c.unreadCount || 0) + 1
                : c.unreadCount,
              channels: (c.channels || []).map((ch: any) =>
                ch.id === chId
                  ? {
                      ...ch,
                      unreadCount: (ch.unreadCount || 0) + 1,
                      messagesCount: (ch.messagesCount || 0) + 1,
                    }
                  : ch,
              ),
            }));
          return {
            ...old,
            myCampus: bump(old.myCampus),
            crossSchool: bump(old.crossSchool),
          };
        });
      }
      void refetchHub();
    });

    socket.on("community:message:updated", () => void refetchChannelMsgs());
    socket.on("community:message:deleted", () => void refetchChannelMsgs());
    socket.on("community:read", () => void refetchHub());

    socket.on("community:typing", (p: { channelId?: string; userId?: string; fullName?: string; isTyping?: boolean }) => {
      if (p?.userId === user?.id) return;
      if (p?.channelId && p.channelId === activeChannelRef.current) {
        setTypingBanner(p.isTyping ? `${p.fullName || "Scholar"} is typing...` : null);
      }
    });

    socket.on("dm:message:new", (payload: { conversationId?: string; message?: any }) => {
      const dmId = payload?.conversationId;
      const incoming = payload?.message;
      const isFromOther = Boolean(incoming?.senderId && incoming.senderId !== user?.id);
      const isViewingThis =
        zoneRef.current === "DMS" && Boolean(dmId) && activeDmRef.current === dmId;

      if (dmId && incoming) {
        queryClient.setQueryData(["web", "communities", "dms"], (old: any[] | undefined) => {
          if (!Array.isArray(old)) return old;
          return old.map((d) =>
            d.id === dmId
              ? {
                  ...d,
                  lastMessageText: incoming.content || (incoming.fileName ? `Shared ${incoming.fileName}` : d.lastMessageText),
                  lastMessageAt: incoming.createdAt || new Date().toISOString(),
                  lastSenderId: incoming.senderId || d.lastSenderId,
                  unreadCount: isFromOther && !isViewingThis ? Number(d.unreadCount || 0) + 1 : 0,
                }
              : d,
          );
        });
        if (isFromOther && !isViewingThis) {
          queryClient.setQueryData(["web", "communities", "hub"], (old: any) =>
            old ? { ...old, unreadDmCount: Number(old.unreadDmCount || 0) + 1 } : old,
          );
        }
      }

      if (isViewingThis) {
        void refetchDmMsgs();
        socket.emit("dm:read", { conversationId: dmId });
      }
      void refetchDms();
      void refetchHub();
    });

    socket.on("dm:read", (payload?: { conversationId?: string; readerId?: string; readAt?: string }) => {
      const dmId = payload?.conversationId;
      const readAt = payload?.readAt || new Date().toISOString();
      if (dmId && payload?.readerId && payload.readerId !== user?.id) {
        queryClient.setQueryData(["web", "communities", "dm", dmId], (old: any) => {
          if (!old?.messages) return old;
          return {
            ...old,
            messages: old.messages.map((m: any) =>
              m.senderId === user?.id && !m.readAt
                ? { ...m, readAt, deliveredAt: m.deliveredAt || readAt }
                : m,
            ),
          };
        });
        queryClient.setQueryData(["web", "communities", "dms"], (old: any[] | undefined) => {
          if (!Array.isArray(old)) return old;
          return old.map((d) =>
            d.id === dmId && d.lastSenderId === user?.id
              ? { ...d, lastReadAt: readAt }
              : d,
          );
        });
      }
      if (dmId && dmId === activeDmRef.current) {
        void refetchDmMsgs();
      }
      void refetchDms();
      void refetchHub();
    });

    socket.on("dm:typing", (p: { conversationId?: string; userId?: string; fullName?: string; isTyping?: boolean }) => {
      if (p?.userId === user?.id) return;
      if (p?.conversationId && p.conversationId === activeDmRef.current) {
        setTypingBanner(p.isTyping ? `${p.fullName || "Peer"} is typing...` : null);
      }
    });

    socket.on("disconnect", () => setSocketConnected(false));

    socketRef.current = socket;
    return () => {
      socket.disconnect();
      setSocketConnected(false);
    };
  }, [accessToken, user?.id, queryClient, refetchChannelMsgs, refetchDmMsgs, refetchDms, refetchHub]);

  // Enter rooms & clear unreads when opening a Channel
  useEffect(() => {
    setTypingBanner(null);
    if (!activeChannelId) return;
    socketRef.current?.emit("join:channel", { channelId: activeChannelId });
    socketRef.current?.emit("channel:read", { channelId: activeChannelId });
    void communitiesApi
      .markChannelRead(activeChannelId)
      .then(() => {
        queryClient.setQueryData(["web", "communities", "hub"], (old: any) => {
          if (!old) return old;
          const clear = (list: any[]) =>
            (list || []).map((c: any) => ({
              ...c,
              channels: (c.channels || []).map((ch: any) =>
                ch.id === activeChannelId ? { ...ch, unreadCount: 0 } : ch,
              ),
            }));
          return {
            ...old,
            myCampus: clear(old.myCampus),
            crossSchool: clear(old.crossSchool),
          };
        });
      })
      .catch(() => undefined);
  }, [activeChannelId, queryClient]);

  // Enter room & mark DM read when opening a DM conversation
  useEffect(() => {
    setTypingBanner(null);
    if (!activeDmId) return;
    socketRef.current?.emit("join:dm", { conversationId: activeDmId });
    socketRef.current?.emit("dm:read", { conversationId: activeDmId });
    let clearedCount = 0;
    queryClient.setQueryData(["web", "communities", "dms"], (old: any[] | undefined) => {
      if (!old) return old;
      return old.map((d) => {
        if (d.id === activeDmId) {
          clearedCount = Number(d.unreadCount || 0);
          return { ...d, unreadCount: 0 };
        }
        return d;
      });
    });
    if (clearedCount > 0) {
      queryClient.setQueryData(["web", "communities", "hub"], (old: any) =>
        old
          ? { ...old, unreadDmCount: Math.max(0, Number(old.unreadDmCount || 0) - clearedCount) }
          : old,
      );
    }
    void refetchHub();
  }, [activeDmId, queryClient, refetchHub]);

  const arcadeBasePath = pathname?.startsWith("/school-admin")
    ? "/school-admin/arcade"
    : "/app/arcade";

  const handleLaunchGameFromCard = (meta: Record<string, any>, isMine: boolean) => {
    const gameKey = String(meta?.gameKey || "ARCADE");
    setIsGamePickerOpen(false);
    if (gameKey === "BATTLE" && meta?.roomPin) {
      const mode = isMine ? "HOST" : "JOIN";
      router.push(
        `${arcadeBasePath}?tab=BATTLE&mode=${mode}&pin=${encodeURIComponent(String(meta.roomPin))}`,
      );
      return;
    }
    if (
      gameKey === "SPEED_MATH" ||
      gameKey === "MEMORY_MATCH" ||
      gameKey === "CONCEPT_SCRAMBLE" ||
      gameKey === "ORDER_IT" ||
      gameKey === "TRUE_FALSE" ||
      gameKey === "QUIZ"
    ) {
      router.push(`${arcadeBasePath}?tab=ARCADE&game=${encodeURIComponent(gameKey)}`);
      return;
    }
    router.push(arcadeBasePath);
  };

  const handleSendGameInvite = async (game: ChatGameItem) => {
    if (!requireCommunitiesAccess("Game invites in chat")) return;
    if (isChannelZone && !activeChannelId) return;
    if (zone === "DMS" && !activeDmId) return;
    setSendingGameInvite(game.key);

    const roomPin =
      game.key === "BATTLE" ? `SPK-${Math.floor(1000 + Math.random() * 9000)}` : undefined;

    const attachmentMeta = {
      gameKey: game.key,
      gameTitle: game.title,
      route: game.route,
      color: game.color,
      roomPin,
      hostUserId: user?.id,
      hostName: user?.fullName || "Study Peer",
    };

    const content =
      game.key === "BATTLE"
        ? `🎮 Challenged you to a 1v1 Live Quiz Duel! (Room PIN: ${roomPin}) — Tap below to join the match.`
        : `🎮 Let's play ${game.title}! Tap below to launch it now.`;

    try {
      if (isChannelZone && activeChannelId) {
        await communitiesApi.sendChannelMessage(activeChannelId, {
          content,
          attachmentType: "GAME_INVITE",
          attachmentMeta,
        });
        await refetchChannelMsgs();
        void refetchHub();
      } else if (zone === "DMS" && activeDmId) {
        await communitiesApi.sendDmMessage(activeDmId, {
          content,
          attachmentType: "GAME_INVITE",
          attachmentMeta,
        });
        await refetchDmMsgs();
        void refetchDms();
      }
      setIsGamePickerOpen(false);
      toast.success(
        game.key === "BATTLE"
          ? `Duel invite sent! Launching room ${roomPin}...`
          : `Game invite sent! Opening ${game.title}...`,
      );
      handleLaunchGameFromCard(attachmentMeta, true);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSendingGameInvite(null);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireCommunitiesAccess("Send messages")) return;
    const content = msgInput.trim();
    if (!content || sendingText) return;
    setSendingText(true);
    setMsgInput("");
    const currentReply = replyTo;
    setReplyTo(null);
    try {
      if (isChannelZone && activeChannelId) {
        await communitiesApi.sendChannelMessage(activeChannelId, {
          content,
          replyToId: currentReply?.id,
        });
        await refetchChannelMsgs();
        void refetchHub();
      } else if (zone === "DMS" && activeDmId) {
        await communitiesApi.sendDmMessage(activeDmId, { content });
        await refetchDmMsgs();
        void refetchDms();
      }
    } catch (err) {
      setMsgInput(content);
      setReplyTo(currentReply);
      toast.error(extractWebApiError(err));
    } finally {
      setSendingText(false);
    }
  };

  const handleFileAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!requireCommunitiesAccess("Send chat attachments")) {
      e.target.value = "";
      return;
    }
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingAttachment(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const full = String(reader.result || "");
      const base64 = full.includes(",") ? full.split(",")[1] : full;
      const isImg = file.type.startsWith("image/");
      try {
        const uploaded = await communitiesApi.uploadMedia({
          base64,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          kind: isImg ? "IMAGE" : "DOCUMENT",
        });
        const payload = {
          content: isImg ? "" : file.name,
          attachmentType: (isImg ? "IMAGE" : "DOCUMENT") as "IMAGE" | "DOCUMENT",
          attachmentMeta: uploaded,
        };
        if (isChannelZone && activeChannelId) {
          await communitiesApi.sendChannelMessage(activeChannelId, payload);
          await refetchChannelMsgs();
          void refetchHub();
        } else if (zone === "DMS" && activeDmId) {
          await communitiesApi.sendDmMessage(activeDmId, payload);
          await refetchDmMsgs();
          void refetchDms();
        }
      } catch (err) {
        toast.error(extractWebApiError(err));
      } finally {
        setUploadingAttachment(false);
      }
    };
    reader.onerror = () => {
      setUploadingAttachment(false);
      toast.error("Could not read selected file.");
    };
    reader.readAsDataURL(file);
  };

  const toggleVoiceRecording = async () => {
    if (!recordingVoice && !requireCommunitiesAccess("Voice notes")) return;
    if (recordingVoice && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingVoice(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      const started = Date.now();
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = async () => {
          const full = String(reader.result || "");
          const base64 = full.includes(",") ? full.split(",")[1] : full;
          try {
            const uploaded = await communitiesApi.uploadMedia({
              base64,
              fileName: `voice-${Date.now()}.webm`,
              mimeType: "audio/webm",
              kind: "AUDIO",
              durationMs: Date.now() - started,
            });
            const payload = {
              content: "",
              attachmentType: "VOICE" as const,
              attachmentMeta: uploaded,
            };
            if (isChannelZone && activeChannelId) {
              await communitiesApi.sendChannelMessage(activeChannelId, payload);
              await refetchChannelMsgs();
              void refetchHub();
            } else if (zone === "DMS" && activeDmId) {
              await communitiesApi.sendDmMessage(activeDmId, payload);
              await refetchDmMsgs();
              void refetchDms();
            }
          } catch (err) {
            toast.error(extractWebApiError(err));
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecordingVoice(true);
    } catch {
      toast.error("Microphone permission is needed to record voice notes.");
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireCommunitiesAccess("Create community")) return;
    if (!newCommName.trim()) return;
    setCreatingComm(true);
    try {
      await communitiesApi.create({
        name: newCommName.trim(),
        description: newCommDesc.trim() || undefined,
        zone: newCommZone,
      });
      toast.success("Community created!");
      setCreateCommOpen(false);
      setNewCommName("");
      setNewCommDesc("");
      setZone(newCommZone);
      await refetchHub();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCreatingComm(false);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireCommunitiesAccess("Create channel")) return;
    if (!createChanForComm?.id || !newChanName.trim()) return;
    setCreatingChan(true);
    try {
      const ch = await communitiesApi.createChannel(createChanForComm.id, {
        name: newChanName.trim(),
        description: newChanDesc.trim() || undefined,
        type: "TEXT",
      });
      toast.success(`Created #${ch?.name || newChanName.trim()}!`);
      setCreateChanForComm(null);
      setNewChanName("");
      setNewChanDesc("");
      await refetchHub();
      if (ch?.id) setActiveChannelId(ch.id);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCreatingChan(false);
    }
  };

  const campusCommunities = useMemo(() => hub?.myCampus || [], [hub]);
  const crossCommunities = useMemo(() => hub?.crossSchool || [], [hub]);

  const countUnreadInList = (list: any[]) =>
    list.reduce(
      (sum: number, comm: any) =>
        sum +
        (comm.channels || []).reduce(
          (s: number, ch: any) => s + Number(ch.unreadCount || 0),
          0,
        ),
      0,
    );

  const zoneCommunities = useMemo(() => {
    const base = zone === "CROSS_SCHOOL" ? crossCommunities : campusCommunities;
    const q = channelSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c: any) =>
        String(c.name || "").toLowerCase().includes(q) ||
        (c.channels || []).some((ch: any) => String(ch.name || "").toLowerCase().includes(q)),
    );
  }, [zone, campusCommunities, crossCommunities, channelSearch]);

  const totalUnreadCampus = countUnreadInList(campusCommunities);
  const totalUnreadCross = countUnreadInList(crossCommunities);
  const totalUnreadDms = Math.max(
    Number(hub?.unreadDmCount ?? 0),
    dms.reduce((s: number, d: any) => s + Number(d.unreadCount || 0), 0),
  );

  const hasActiveRoom =
    (isChannelZone && Boolean(activeChannelId)) ||
    (zone === "DMS" && Boolean(activeDmId));
  const messages: any[] =
    isChannelZone ? channelData?.messages || [] : dmData?.messages || [];
  const pinnedMessage = useMemo(
    () => (isChannelZone ? messages.find((m: any) => m.isPinned) : null),
    [isChannelZone, messages],
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeChannelId, activeDmId]);

  const activeDmItem = dms.find((d: any) => d.id === activeDmId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Study Communities &amp; Peer DMs
          </h1>
          <p className="text-xs text-slate-500">
            {hub?.onlineUsersCount ?? 0} scholars online · Real-time channels, voice notes &amp; files
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            {[
              ...(!isIndependent
                ? [{ id: "MY_CAMPUS" as const, label: "My Campus", unreadCount: totalUnreadCampus }]
                : []),
              {
                id: "CROSS_SCHOOL" as const,
                label: isIndependent ? "Study Hubs" : "Cross-School",
                unreadCount: totalUnreadCross,
              },
              {
                id: "DMS" as const,
                label: dms.length > 0 ? `DMs (${dms.length})` : "DMs",
                unreadCount: totalUnreadDms,
              },
              { id: "PEERS" as const, label: "Find Peers", unreadCount: 0 },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setZone(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  zone === t.id
                    ? "bg-indigo-600 text-white"
                    : t.unreadCount > 0
                      ? "text-emerald-600 dark:text-emerald-400 font-extrabold bg-emerald-50/70 dark:bg-emerald-950/30"
                      : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <span>{t.label}</span>
                {t.unreadCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                      zone === t.id
                        ? "bg-emerald-400 text-slate-950"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {t.unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
          {isChannelZone && (
            <button
              type="button"
              onClick={() => {
                if (!requireCommunitiesAccess("Create community")) return;
                setNewCommZone(zone === "CROSS_SCHOOL" ? "CROSS_SCHOOL" : "MY_CAMPUS");
                setCreateCommOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Community
            </button>
          )}
        </div>
      </div>

      {zone === "PEERS" ? (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <input
              value={peerSearch}
              onChange={(e) => setPeerSearch(e.target.value)}
              placeholder="Search scholars by name, department, or school..."
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm"
            />
            <div className="flex gap-1.5 text-xs">
              {(
                [
                  { id: "ALL" as const, label: "All Scholars" },
                  ...(!isIndependent ? [{ id: "MY_CAMPUS" as const, label: "My Campus" }] : []),
                  {
                    id: "OTHER_SCHOOLS" as const,
                    label: isIndependent ? "School Scholars" : "Other Schools",
                  },
                ]
              ).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setPeerScope(sc.id)}
                  className={`rounded-xl px-3 py-2 font-bold cursor-pointer ${
                    peerScope === sc.id
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {peers.map((p: any) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 p-3.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar avatarUrl={p.avatarUrl} name={p.fullName} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{p.fullName}</p>
                    <p className="truncate text-slate-500">
                      {p.schoolName || "Independent Scholar"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={startingDmUserId === p.id}
                  onClick={async () => {
                    if (!requireCommunitiesAccess("Start direct message")) return;
                    setStartingDmUserId(p.id);
                    try {
                      const dm = await communitiesApi.startDm(p.id);
                      setZone("DMS");
                      setActiveDmId(dm.id);
                      await refetchDms();
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                    } finally {
                      setStartingDmUserId(null);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white disabled:opacity-60 cursor-pointer"
                >
                  {startingDmUserId === p.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageCircle className="h-3.5 w-3.5" />
                  )}
                  {startingDmUserId === p.id ? "Opening..." : "Chat"}
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Room List */}
          <div
            className={`lg:col-span-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 ${
              hasActiveRoom ? "hidden lg:block" : "block"
            }`}
          >
            {isChannelZone ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={channelSearch}
                    onChange={(e) => setChannelSearch(e.target.value)}
                    placeholder="Filter communities & channels..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-xs"
                  />
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!requireCommunitiesAccess("Join community")) return;
                    if (!inviteCodeInput.trim()) {
                      toast.error("Enter a community invite code first.");
                      return;
                    }
                    setJoiningByCode(true);
                    try {
                      await communitiesApi.joinCode(inviteCodeInput.trim());
                      setInviteCodeInput("");
                      await refetchHub();
                      toast.success("Joined community!");
                    } catch (err) {
                      toast.error(extractWebApiError(err));
                    } finally {
                      setJoiningByCode(false);
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={inviteCodeInput}
                    onChange={(e) => setInviteCodeInput(e.target.value)}
                    placeholder="Join by invite code..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={joiningByCode}
                    className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                    title="Join community"
                  >
                    {joiningByCode ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                  </button>
                </form>

                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {zoneCommunities.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400">
                      No communities found in this zone.
                    </p>
                  ) : (
                    zoneCommunities.map((comm: any) => {
                      const commTotalMsgs = (comm.channels || []).reduce(
                        (acc: number, c: any) => acc + Number(c.messagesCount || 0),
                        0,
                      );
                      const commUnread = (comm.channels || []).reduce(
                        (acc: number, c: any) => acc + Number(c.unreadCount || 0),
                        0,
                      );
                      return (
                        <div
                          key={comm.id}
                          className="rounded-2xl border border-slate-100 dark:border-slate-800 p-3 space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-extrabold text-slate-900 dark:text-white">
                                {comm.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {comm.membersCount} members ·{" "}
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {commTotalMsgs.toLocaleString()} total msgs
                                </span>
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {commUnread > 0 && (
                                <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                  {commUnread}
                                </span>
                              )}
                              {comm.isMember ? (
                                <>
                                  <button
                                    type="button"
                                    title="Create Channel"
                                    onClick={() => {
                                      if (!requireCommunitiesAccess("Create channel")) return;
                                      setCreateChanForComm(comm);
                                    }}
                                    className="rounded-lg p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={mutingCommId === comm.id}
                                    title={comm.isMuted ? "Unmute notifications" : "Mute notifications"}
                                    onClick={async () => {
                                      if (!requireCommunitiesAccess("Manage notifications")) return;
                                      setMutingCommId(comm.id);
                                      try {
                                        await communitiesApi.setMuted(comm.id, !comm.isMuted);
                                        await refetchHub();
                                        toast.success(comm.isMuted ? "Unmuted community" : "Muted community");
                                      } catch (err) {
                                        toast.error(extractWebApiError(err));
                                      } finally {
                                        setMutingCommId(null);
                                      }
                                    }}
                                    className="rounded-lg p-1 text-slate-400 hover:text-amber-500 disabled:opacity-50 cursor-pointer"
                                  >
                                    {mutingCommId === comm.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
                                    ) : comm.isMuted ? (
                                      <BellOff className="h-3.5 w-3.5 text-amber-500" />
                                    ) : (
                                      <BellRing className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={leavingCommId === comm.id}
                                    title="Leave community"
                                    onClick={async () => {
                                      if (!requireCommunitiesAccess("Leave community")) return;
                                      setLeavingCommId(comm.id);
                                      try {
                                        await communitiesApi.leave(comm.id);
                                        if (
                                          (comm.channels || []).some(
                                            (ch: any) => ch.id === activeChannelId,
                                          )
                                        ) {
                                          setActiveChannelId(null);
                                        }
                                        await refetchHub();
                                        toast.success(`Left ${comm.name}`);
                                      } catch (err) {
                                        toast.error(extractWebApiError(err));
                                      } finally {
                                        setLeavingCommId(null);
                                      }
                                    }}
                                    className="rounded-lg p-1 text-slate-400 hover:text-rose-500 disabled:opacity-50 cursor-pointer"
                                  >
                                    {leavingCommId === comm.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                                    ) : (
                                      <LogOut className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={joiningCommId === comm.id}
                                  onClick={async () => {
                                    if (!requireCommunitiesAccess("Join community")) return;
                                    setJoiningCommId(comm.id);
                                    try {
                                      await communitiesApi.join(comm.id);
                                      const fresh = await refetchHub();
                                      const joinedList = [
                                        ...(fresh.data?.myCampus || []),
                                        ...(fresh.data?.crossSchool || []),
                                      ];
                                      const joinedComm =
                                        joinedList.find((c: any) => c.id === comm.id) || comm;
                                      const firstCh = joinedComm?.channels?.[0];
                                      if (firstCh?.id) {
                                        setActiveChannelId(firstCh.id);
                                      }
                                      toast.success(`Joined ${comm.name}!`);
                                    } catch (err) {
                                      toast.error(extractWebApiError(err));
                                    } finally {
                                      setJoiningCommId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                                >
                                  {joiningCommId === comm.id && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  {joiningCommId === comm.id ? "Joining..." : "Join"}
                                </button>
                              )}
                            </div>
                          </div>
                        {comm.isMember && (
                          <div className="space-y-1 pl-1">
                            {(comm.channels || []).map((ch: any) => {
                              const unread = Number(ch.unreadCount || 0);
                              const totalMsgs = Number(ch.messagesCount || 0);
                              const isActive = activeChannelId === ch.id;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() => setActiveChannelId(ch.id)}
                                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left cursor-pointer transition-colors ${
                                    isActive
                                      ? "bg-indigo-600 text-white"
                                      : unread > 0
                                        ? "bg-emerald-50/70 dark:bg-emerald-950/30 text-slate-900 dark:text-white font-extrabold hover:bg-emerald-100/80"
                                        : "text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <Hash className="h-3.5 w-3.5 shrink-0" />
                                    <span className={`truncate ${unread > 0 ? "font-extrabold" : ""}`}>
                                      {ch.name}
                                    </span>
                                  </span>
                                  <span className="flex items-center gap-1.5 shrink-0">
                                    {unread > 0 && !isActive ? (
                                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                                        {unread} unread {unread === 1 ? "message" : "messages"}
                                      </span>
                                    ) : totalMsgs > 0 ? (
                                      <span
                                        className={`text-[10px] font-mono ${
                                          isActive ? "text-indigo-100" : "text-slate-400"
                                        }`}
                                      >
                                        {totalMsgs}
                                      </span>
                                    ) : null}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto">
                {dms.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No direct messages yet. Use Find Peers to start a chat!
                  </p>
                ) : (
                  dms.map((dm: any) => {
                    const peer = dm.peer || dm.otherUser;
                    const unread = Number(dm.unreadCount || 0);
                    const isActive = activeDmId === dm.id;
                    const lastPreview =
                      dm.lastMessageText || dm.lastMessage?.content || "Tap to open chat";
                    return (
                      <button
                        key={dm.id}
                        type="button"
                        onClick={() => setActiveDmId(dm.id)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-3 text-left text-xs cursor-pointer transition-colors ${
                          isActive
                            ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15"
                            : unread > 0
                              ? "border-emerald-300 bg-emerald-50/60 dark:border-emerald-700/50 dark:bg-emerald-950/25"
                              : "border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <UserAvatar
                              avatarUrl={peer?.avatarUrl}
                              name={peer?.fullName || "Direct Chat"}
                              size="sm"
                            />
                            {peer?.isOnline && (
                              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className={`truncate ${unread > 0 ? "font-extrabold text-slate-900 dark:text-white" : "font-bold"}`}>
                              {peer?.fullName || peer?.email || "Member"}
                            </p>
                            {peer?.school?.name && (
                              <p className="truncate text-[10px] text-indigo-600 dark:text-indigo-400">
                                {peer.school.name}
                              </p>
                            )}
                            <p
                              className={`flex items-center gap-1 truncate text-[11px] ${
                                unread > 0
                                  ? "font-bold text-slate-800 dark:text-slate-200"
                                  : "text-slate-500"
                              }`}
                            >
                              {dm.lastSenderId === user?.id && (
                                <MessageStatusTick
                                  isDm
                                  readAt={dm.lastReadAt}
                                  deliveredAt={dm.lastDeliveredAt}
                                  onAccent={false}
                                />
                              )}
                              <span className="truncate">{lastPreview}</span>
                            </p>
                          </div>
                        </div>

                        {unread > 0 && !isActive && (
                          <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                            {unread} unread
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Right Chat Window */}
          <div
            className={`lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col min-h-[480px] max-h-[640px] ${
              hasActiveRoom ? "flex" : "hidden lg:flex"
            }`}
          >
            {!hasActiveRoom ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-slate-400">
                <Users className="h-10 w-10 text-indigo-400 mb-2" />
                Select a channel or conversation to start chatting.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChannelId(null);
                        setActiveDmId(null);
                      }}
                      className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div>
                      <p className="text-sm font-extrabold">
                        {isChannelZone
                          ? `# ${channelData?.channel?.name || "Channel"}`
                          : dmData?.peer?.fullName ||
                            activeDmItem?.peer?.fullName ||
                            dmData?.otherUser?.fullName ||
                            activeDmItem?.otherUser?.fullName ||
                            "Direct Message"}
                      </p>
                      {typingBanner && (
                        <p className="text-[11px] font-semibold text-emerald-600 animate-pulse">
                          {typingBanner}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isChannelZone && messages.length > 0 && (
                      <span className="hidden sm:inline text-[11px] font-semibold text-slate-400">
                        {messages.length} loaded msgs
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!requireCommunitiesAccess("Play Games in chat")) return;
                        setIsGamePickerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-600 to-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs hover:from-pink-500 hover:to-rose-500 cursor-pointer"
                      title="Challenge chat members to play an educative game together"
                    >
                      <Gamepad2 className="h-3.5 w-3.5" />
                      <span>Play Games</span>
                    </button>
                  </div>
                </div>

                {pinnedMessage && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300/60 bg-amber-50/70 dark:bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                      <Pin className="h-3.5 w-3.5 shrink-0" />
                      <strong>Pinned:</strong>
                      <span className="truncate">{pinnedMessage.content || "Media message"}</span>
                    </span>
                  </div>
                )}

                <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                  {messages.map((m: any) => {
                    const isMine = m.senderId === user?.id || m.sender?.id === user?.id;
                    const reactionsList = Array.isArray(m.reactions)
                      ? m.reactions
                      : m.reactions && typeof m.reactions === "object"
                        ? Object.entries(m.reactions).map(([emoji, count]) => ({ emoji, count }))
                        : [];
                    return (
                      <div
                        key={m.id}
                        className={`group flex flex-col ${isMine ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[10px] text-slate-400">
                            {m.sender?.fullName || (isMine ? "You" : "Peer")} ·{" "}
                            {m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                          </span>
                          {m.isPinned && (
                            <span className="text-[10px] font-bold text-amber-500">Pinned</span>
                          )}
                        </div>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 ${
                            isMine
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                          }`}
                        >
                          {m.replyTo && (
                            <div
                              className={`rounded-lg border-l-2 px-2 py-1 text-[10px] ${
                                isMine
                                  ? "border-white/60 bg-white/15 text-indigo-100"
                                  : "border-indigo-500 bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300"
                              }`}
                            >
                              <p className="font-bold">{m.replyTo.sender?.fullName || "Reply"}</p>
                              <p className="truncate">{m.replyTo.content || "Attachment"}</p>
                            </div>
                          )}
                          {m.attachmentType === "IMAGE" && m.attachmentMeta?.url && (
                            <button
                              type="button"
                              onClick={() => setLightboxImg(m.attachmentMeta.url)}
                              className="block cursor-pointer"
                            >
                              <img
                                src={m.attachmentMeta.url}
                                alt="attachment"
                                className="max-h-48 rounded-xl object-cover"
                              />
                            </button>
                          )}
                          {m.attachmentType === "VOICE" && m.attachmentMeta?.url && (
                            <audio controls src={m.attachmentMeta.url} className="max-w-[220px]" />
                          )}
                          {m.attachmentType === "DOCUMENT" && m.attachmentMeta?.url && (
                            <a
                              href={m.attachmentMeta.url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline font-bold"
                            >
                              📄 {m.content || "Download Document"}
                            </a>
                          )}
                          {m.attachmentType === "GAME_INVITE" && m.attachmentMeta?.gameTitle && (
                            <div
                              className={`rounded-xl border p-2.5 space-y-2 ${
                                isMine
                                  ? "border-white/30 bg-white/15"
                                  : "border-pink-200 dark:border-pink-800/60 bg-pink-50/70 dark:bg-slate-900"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                                  style={{ backgroundColor: m.attachmentMeta.color || "#ec4899" }}
                                >
                                  <Gamepad2 className="h-4 w-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`truncate text-xs font-extrabold ${
                                      isMine ? "text-white" : "text-slate-900 dark:text-white"
                                    }`}
                                  >
                                    {m.attachmentMeta.gameTitle}
                                  </p>
                                  <p
                                    className={`truncate text-[10px] ${
                                      isMine
                                        ? "text-indigo-100"
                                        : "text-slate-500 dark:text-slate-400"
                                    }`}
                                  >
                                    {m.attachmentMeta.roomPin
                                      ? `Live Room PIN: ${m.attachmentMeta.roomPin}`
                                      : "StudentSpark Educative Games"}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleLaunchGameFromCard(m.attachmentMeta, isMine)}
                                className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition-opacity hover:opacity-90 cursor-pointer ${
                                  isMine
                                    ? "bg-white text-indigo-600"
                                    : "text-white"
                                }`}
                                style={
                                  isMine
                                    ? undefined
                                    : { backgroundColor: m.attachmentMeta.color || "#4f46e5" }
                                }
                              >
                                <PlayCircle className="h-3.5 w-3.5" />
                                <span>
                                  {m.attachmentMeta.gameKey === "BATTLE"
                                    ? isMine
                                      ? "Enter Hosted Arena →"
                                      : "Accept & Join Duel →"
                                    : "Play Game Now →"}
                                </span>
                              </button>
                            </div>
                          )}
                          {m.content && m.attachmentType !== "DOCUMENT" && (
                            <p className="whitespace-pre-wrap">{m.content}</p>
                          )}
                          {isMine && (
                            <div className="flex items-center justify-end gap-1 pt-0.5 text-[10px] text-indigo-100/90">
                              <span>
                                {m.createdAt
                                  ? new Date(m.createdAt).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : ""}
                              </span>
                              <MessageStatusTick
                                isDm={!isChannelZone}
                                readAt={m.readAt}
                                deliveredAt={m.deliveredAt}
                                onAccent
                              />
                            </div>
                          )}
                        </div>
                        {reactionsList.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {reactionsList.map((r: any, ri: number) => (
                              <button
                                key={`${r.emoji}-${ri}`}
                                type="button"
                                onClick={async () => {
                                  if (!isChannelZone || !requireCommunitiesAccess("React to messages")) return;
                                  try {
                                    await communitiesApi.reactMessage(m.id, r.emoji);
                                    void refetchChannelMsgs();
                                  } catch (err) {
                                    toast.error(extractWebApiError(err));
                                  }
                                }}
                                className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                              >
                                {r.emoji} {r.count ?? r.users?.length ?? 1}
                              </button>
                            ))}
                          </div>
                        )}
                        {isChannelZone && (
                          <div className="mt-0.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity text-[10px]">
                            {QUICK_REACTIONS.map((emo) => (
                              <button
                                key={emo}
                                type="button"
                                onClick={async () => {
                                  if (!requireCommunitiesAccess("React to messages")) return;
                                  try {
                                    await communitiesApi.reactMessage(m.id, emo);
                                    void refetchChannelMsgs();
                                  } catch (err) {
                                    toast.error(extractWebApiError(err));
                                  }
                                }}
                                className="rounded px-1 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {emo}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                if (!requireCommunitiesAccess("Reply to messages")) return;
                                setReplyTo(m);
                              }}
                              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
                            >
                              <CornerUpLeft className="h-3 w-3" /> Reply
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!requireCommunitiesAccess("Pin messages")) return;
                                try {
                                  await communitiesApi.togglePin(m.id);
                                  void refetchChannelMsgs();
                                } catch (err) {
                                  toast.error(extractWebApiError(err));
                                }
                              }}
                              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-slate-500 hover:text-amber-500 cursor-pointer"
                            >
                              <Pin className="h-3 w-3" /> {m.isPinned ? "Unpin" : "Pin"}
                            </button>
                            {isMine && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!requireCommunitiesAccess("Delete messages")) return;
                                  try {
                                    await communitiesApi.deleteMessage(m.id);
                                    void refetchChannelMsgs();
                                  } catch (err) {
                                    toast.error(extractWebApiError(err));
                                  }
                                }}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold text-slate-500 hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {replyTo && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-1.5 text-[11px]">
                    <span className="truncate">
                      Replying to <strong>{replyTo.sender?.fullName || "Message"}:</strong>{" "}
                      {replyTo.content || "Attachment"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {commLocked ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                      <Lock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      Communities &amp; DMs is in view-only preview on your current plan.
                    </span>
                    <button
                      type="button"
                      onClick={() => requireCommunitiesAccess("Communities & DMs")}
                      className="rounded-xl bg-amber-600 px-3.5 py-1.5 font-bold text-white hover:bg-amber-500 cursor-pointer"
                    >
                      Upgrade Plan
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendText}
                    className="mt-3 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3"
                  >
                    <label
                      className={`rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                        uploadingAttachment ? "opacity-60 pointer-events-none" : ""
                      }`}
                    >
                      {uploadingAttachment ? (
                        <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                      ) : (
                        <Paperclip className="h-4 w-4" />
                      )}
                      <input
                        type="file"
                        accept="image/*,.pdf,.doc,.docx"
                        onChange={handleFileAttachment}
                        disabled={uploadingAttachment}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void toggleVoiceRecording()}
                      className={`rounded-xl p-2.5 cursor-pointer ${
                        recordingVoice
                          ? "bg-rose-600 text-white animate-pulse"
                          : "border border-slate-200 dark:border-slate-700 text-slate-500"
                      }`}
                      title={recordingVoice ? "Stop & send voice note" : "Record voice note"}
                    >
                      {recordingVoice ? (
                        <Square className="h-4 w-4" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!requireCommunitiesAccess("Play Games in chat")) return;
                        setIsGamePickerOpen(true);
                      }}
                      className="rounded-xl border border-pink-200 dark:border-pink-800/60 bg-pink-50/60 dark:bg-pink-950/30 p-2.5 text-pink-600 dark:text-pink-400 hover:bg-pink-100 dark:hover:bg-pink-950/60 cursor-pointer"
                      title="Play Educative Games Together"
                    >
                      <Gamepad2 className="h-4 w-4" />
                    </button>
                    <input
                      value={msgInput}
                      onChange={(e) => {
                        setMsgInput(e.target.value);
                        if (isChannelZone && activeChannelId) {
                          socketRef.current?.emit("channel:typing", {
                            channelId: activeChannelId,
                            isTyping: e.target.value.length > 0,
                          });
                        } else if (zone === "DMS" && activeDmId) {
                          socketRef.current?.emit("dm:typing", {
                            conversationId: activeDmId,
                            isTyping: e.target.value.length > 0,
                          });
                        }
                      }}
                      placeholder="Type a message..."
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={sendingText || !msgInput.trim()}
                      className="rounded-xl bg-indigo-600 p-2.5 text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
                    >
                      {sendingText ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {isGamePickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setIsGamePickerOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Play App Games Together 🎮
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick a game to post an interactive challenge card in chat &amp; launch the arena for both of you.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGamePickerOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {CHAT_GAMES_CATALOG.map((game) => {
                const Icon = game.icon;
                const isSending = sendingGameInvite === game.key;
                return (
                  <button
                    key={game.key}
                    type="button"
                    disabled={Boolean(sendingGameInvite)}
                    onClick={() => void handleSendGameInvite(game)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 text-left transition-colors hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-white dark:hover:bg-slate-800/80 disabled:opacity-60 cursor-pointer"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: game.color }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                          {game.title}
                        </p>
                        <span
                          className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase"
                          style={{
                            backgroundColor: `${game.color}20`,
                            color: game.color,
                          }}
                        >
                          {game.badge}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-slate-500 mt-0.5">
                        {game.subtitle}
                      </p>
                    </div>
                    <PlayCircle
                      className={`h-5 w-5 shrink-0 ${isSending ? "animate-spin" : ""}`}
                      style={{ color: game.color }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* Create Community Modal */}
      <ModalDialog
        open={createCommOpen}
        onClose={() => setCreateCommOpen(false)}
        title="Create Study Community"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateCommunity} className="space-y-3 text-xs">
          <input
            required
            value={newCommName}
            onChange={(e) => setNewCommName(e.target.value)}
            placeholder="Community name (e.g. FUTO Engineering Hub)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <textarea
            rows={3}
            value={newCommDesc}
            onChange={(e) => setNewCommDesc(e.target.value)}
            placeholder="Short description..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          {!isIndependent && (
            <div className="grid grid-cols-2 gap-2">
              {(["MY_CAMPUS", "CROSS_SCHOOL"] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setNewCommZone(z)}
                  className={`rounded-xl py-2 font-bold cursor-pointer ${
                    newCommZone === z
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {z === "MY_CAMPUS" ? "My Campus Only" : "Cross-School"}
                </button>
              ))}
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateCommOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingComm}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
            >
              {creatingComm ? "Creating..." : "Create Community"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Create Channel Modal */}
      <ModalDialog
        open={Boolean(createChanForComm)}
        onClose={() => setCreateChanForComm(null)}
        title={`New Channel in ${createChanForComm?.name || "Community"}`}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateChannel} className="space-y-3 text-xs">
          <input
            required
            value={newChanName}
            onChange={(e) => setNewChanName(e.target.value)}
            placeholder="Channel name (e.g. past-questions)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <input
            value={newChanDesc}
            onChange={(e) => setNewChanDesc(e.target.value)}
            placeholder="Optional topic..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateChanForComm(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingChan}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
            >
              {creatingChan ? "Adding..." : "Add Channel"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Image Lightbox */}
      <ModalDialog
        open={Boolean(lightboxImg)}
        onClose={() => setLightboxImg(null)}
        title="Image Preview"
        maxWidthClass="max-w-3xl"
      >
        {lightboxImg && (
          <img src={lightboxImg} alt="Preview" className="mx-auto max-h-[75vh] rounded-xl object-contain" />
        )}
      </ModalDialog>
    </div>
  );
}

export default function CommunitiesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">Loading Communities...</div>}>
      <CommunitiesContent />
    </Suspense>
  );
}
