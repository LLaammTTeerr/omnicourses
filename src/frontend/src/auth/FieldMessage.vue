<script setup lang="ts">
defineProps<{ id: string; text: string | undefined }>();
</script>

<template>
  <p class="field-msg"><span v-if="text" :id="id">{{ text }}</span></p>
</template>
