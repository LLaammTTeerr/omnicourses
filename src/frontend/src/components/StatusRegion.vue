<template>
  <div class="status-region" role="status"><slot /></div>
</template>

<style scoped>
.status-region:empty { position: absolute; }
</style>
