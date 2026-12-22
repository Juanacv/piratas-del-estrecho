<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { BoardView } from '../board/BoardView.ts';
import { useGame } from '../store.ts';

const store = useGame();
const host = ref<HTMLElement | null>(null);
let view: BoardView | null = null;
onMounted(() => {
  view = new BoardView(host.value as HTMLElement);
  view.setScale(store.scale);
  view.onHover = (c) => { store.hover = c; };
  view.onClick = (c, b) => { void store.clickCell(c, b); };
  view.onCamera = () => { store.camRev++; };
  store.attachView(view);
  if (import.meta.env.DEV) (window as unknown as { __view: unknown }).__view = view;
});
watch(() => store.scale, (s) => view?.setScale(s));
onBeforeUnmount(() => { store.attachView(null); view?.dispose(); view = null; });
</script>

<template><div ref="host" class="board-host" /></template>
