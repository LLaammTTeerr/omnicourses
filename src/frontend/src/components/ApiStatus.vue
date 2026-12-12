<script setup lang="ts">
import { fetchHealth } from '../api.js';
import { useAsyncLoad } from '../async-load.js';
import { useMessages } from '../locale.js';

const { status, data: health } = useAsyncLoad('the API status', fetchHealth);
const m = useMessages({
  vi: {
    checking: 'Đang kiểm tra máy chủ…',
    ok: 'Máy chủ và cơ sở dữ liệu đang hoạt động.',
    degraded: 'Máy chủ đang hoạt động nhưng chưa kết nối được cơ sở dữ liệu.',
    unreachable: 'Chưa kết nối được máy chủ.',
  },
  en: {
    checking: 'Checking the server…',
    ok: 'The server and the database are up.',
    degraded: 'The server is up but cannot reach the database.',
    unreachable: 'Could not reach the server.',
  },
});
</script>

<template>
  <p v-if="status === 'failed'" data-test="status">{{ m.unreachable }}</p>
  <p v-else-if="health" data-test="status">{{ m[health.status] }}</p>
  <p v-else data-test="status">{{ m.checking }}</p>
</template>
