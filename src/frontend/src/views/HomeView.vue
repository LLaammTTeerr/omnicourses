<script setup lang="ts">
import LandingEnd from '../landing/LandingEnd.vue';
import ProductStory from '../landing/ProductStory.vue';
import { usePageTitle } from '../page-title.js';

usePageTitle();
</script>

<template>
  <div>
    <ProductStory />
    <LandingEnd />
  </div>
</template>
