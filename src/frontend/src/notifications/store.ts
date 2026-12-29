import { defineStore } from 'pinia';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { newestOnly, reportFailure } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { fetchUnreadCount, markAllRead, markRead, type Notification } from './api.js';
import { NOTIFICATION_MESSAGES } from './messages.js';

export const UNREAD_POLL_MS = 60_000;

export const asRead = (items: Notification[]): Notification[] => items.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }));

export const useUnread = defineStore('notifications-unread', () => {
  const auth = useAuth();
  const m = useMessages(NOTIFICATION_MESSAGES);
  const toast = useToast();
  const served = ref(0);
  const readIds = ref(new Set<string>());
  const reading = ref(new Map<string, Promise<boolean>>());
  const allRead = ref(0);
  const markingAll = ref(false);
  const count = computed(() => (markingAll.value ? 0 : Math.max(0, served.value - reading.value.size)));
  let session = 0;
  const newest = newestOnly();

  watch(
    () => auth.user?.id,
    () => {
      newest.drop();
      served.value = 0;
      readIds.value.clear();
      reading.value.clear();
      markingAll.value = false;
      session++;
    },
    { flush: 'sync' },
  );

  async function refresh(): Promise<void> {
    if (!auth.signedIn) return;
    const isNewest = newest.start();
    try {
      const { unread } = await fetchUnreadCount();
      if (isNewest()) served.value = unread;
    } catch (e) {
      if (isNewest()) reportFailure('Loading the unread notification count', e);
    }
  }

  function set(unread: number): void {
    newest.drop();
    served.value = unread;
  }

  const isUnread = (item: Notification) => item.readAt === null && !markingAll.value && !readIds.value.has(item.id) && !reading.value.has(item.id);

  function readOne(id: string): Promise<boolean> {
    if (readIds.value.has(id)) return Promise.resolve(true);
    const underWay = reading.value.get(id);
    if (underWay) return underWay;
    const request = saveRead(id);
    reading.value.set(id, request);
    return request;
  }

  async function saveRead(id: string): Promise<boolean> {
    const startedIn = session;
    try {
      await markRead(id);
      if (session !== startedIn) return false;
      readIds.value.add(id);
      served.value = Math.max(0, served.value - 1);
      return true;
    } catch (e) {
      if (session === startedIn && reportFailure('Marking a notification read', e)) toast.show(m.value.markFailed, { label: m.value.retry, run: () => void readAgain(id) });
      return false;
    } finally {
      if (session === startedIn) reading.value.delete(id);
    }
  }

  async function readAgain(id: string): Promise<void> {
    if (await readOne(id)) await refresh();
  }

  async function readAll(): Promise<boolean> {
    if (markingAll.value) return false;
    const startedIn = session;
    markingAll.value = true;
    try {
      const { unread } = await markAllRead();
      if (session !== startedIn) return false;
      allRead.value++;
      set(unread);
      toast.show(m.value.allRead);
      return true;
    } catch (e) {
      if (session === startedIn && reportFailure('Marking every notification read', e)) toast.show(m.value.markFailed, { label: m.value.retry, run: () => void readAll() });
      return false;
    } finally {
      if (session === startedIn) markingAll.value = false;
    }
  }

  return { count, refresh, set, isUnread, allRead, markingAll, readOne, readAll };
});

export function useUnreadPolling(): void {
  const auth = useAuth();
  const unread = useUnread();
  const route = useRoute();
  watch(
    () => route.fullPath,
    () => {
      if (auth.signedIn) void unread.refresh();
    },
    { immediate: true },
  );
  let poll: ReturnType<typeof setInterval> | undefined;
  onMounted(
    () =>
      (poll = setInterval(() => {
        if (!document.hidden) void unread.refresh();
      }, UNREAD_POLL_MS)),
  );
  onBeforeUnmount(() => clearInterval(poll));
}
