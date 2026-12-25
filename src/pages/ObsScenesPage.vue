<template>
  <q-page
    class="obs-scenes column no-wrap"
    :class="{ 'obs-scenes--strip': isStrip }"
  >
    <div class="obs-scenes__title row items-center no-wrap q-pl-sm q-pr-xs">
      <q-icon class="q-mr-sm" color="primary" name="mmm-obs-studio" />
      <div class="col text-weight-medium ellipsis">
        {{ t('obs-scene-window-title') }} · M³
      </div>
      <div class="obs-scenes__connection row items-center no-wrap q-mr-xs">
        <span
          class="obs-scenes__dot q-mr-xs"
          :class="isConnected ? 'bg-positive' : 'bg-negative'"
        />
        {{ connectionLabel }}
      </div>
      <q-btn
        :aria-label="t('obs-collapse-scene-window')"
        class="obs-scenes__no-drag"
        color="primary"
        dense
        flat
        icon="mmm-down"
        round
        size="sm"
        @click="send({ type: 'collapse' })"
      >
        <q-tooltip :delay="500">{{ t('obs-collapse-scene-window') }}</q-tooltip>
      </q-btn>
    </div>

    <div
      v-if="!isConnected"
      class="col column flex-center q-pa-md text-center obs-scenes__no-drag"
    >
      <q-icon color="negative" name="mmm-obs-studio" size="xl" />
      <div class="text-subtitle1 text-weight-medium q-mt-sm">
        {{ t('obs-not-connected') }}
      </div>
      <div class="text-caption q-mb-md">
        {{ t('obs-not-connected-explain') }}
      </div>
      <q-btn
        color="primary"
        icon="mmm-refresh"
        :label="t('obs-reconnect')"
        :loading="state?.connection === 'connecting'"
        no-caps
        unelevated
        @click="send({ type: 'reconnect' })"
      />
    </div>

    <div v-else class="col obs-scenes__body obs-scenes__no-drag">
      <div class="obs-scenes__side">
        <div class="obs-scenes__status">
          <div class="obs-scenes__chip obs-scenes__chip--live">
            <div class="obs-scenes__chip-label row items-center no-wrap">
              <span class="col ellipsis">● {{ t('obs-live') }}</span>
            </div>
            <div class="text-weight-bold ellipsis">{{ liveLabel }}</div>
          </div>
          <div
            class="obs-scenes__chip"
            :class="state?.next ? 'obs-scenes__chip--next' : ''"
          >
            <div class="obs-scenes__chip-label ellipsis">
              {{ t('obs-after-media') }}
            </div>
            <div class="text-weight-bold ellipsis">
              {{ state?.next?.label ?? '—' }}
            </div>
          </div>
        </div>
        <div v-if="hint" class="obs-scenes__hint">{{ hint }}</div>
        <div v-if="state?.recording" class="obs-scenes__recording">
          <q-btn
            class="full-width"
            :color="state.recording.active ? 'negative' : 'primary'"
            :icon="state.recording.active ? 'mmm-stop' : 'mmm-record'"
            :label="
              state.recording.active
                ? t('stop-recording')
                : t('start-recording')
            "
            :loading="state.recording.pending"
            no-caps
            unelevated
            @click="send({ type: 'toggle-recording' })"
          />
        </div>
      </div>

      <div
        v-if="state?.question"
        class="obs-scenes__question column flex-center text-center q-pa-md"
      >
        <div class="text-subtitle1 text-weight-medium">
          {{ t('obs-skip-stage-for-prayer') }}
        </div>
        <div class="q-my-sm">
          {{
            t('obs-skip-stage-for-prayer-explain', {
              scene: state.question.scene,
            })
          }}
        </div>
        <div class="row justify-center q-gutter-sm">
          <q-btn
            color="primary"
            :label="t('obs-keep-stage')"
            no-caps
            unelevated
            @click="send({ type: 'keep-stage' })"
          />
          <q-btn
            color="primary"
            :label="t('obs-use-scene', { scene: state.question.scene })"
            no-caps
            outline
            @click="send({ type: 'skip-stage' })"
          />
        </div>
      </div>
      <div v-else class="obs-scenes__grid">
        <q-btn
          v-for="scene in state?.scenes ?? []"
          :key="scene.id"
          class="obs-scenes__scene"
          :class="sceneClass(scene)"
          :color="sceneColor(scene)"
          dense
          no-caps
          :outline="scene.id !== state?.activeSceneId"
          :title="scene.label"
          unelevated
          @click="send({ scene: scene.id, type: 'pick' })"
        >
          <div class="row items-center no-wrap full-width">
            <q-icon
              v-if="sceneIcon(scene)"
              class="q-mr-xs"
              :name="sceneIcon(scene)"
              size="16px"
            />
            <span class="col ellipsis text-left">{{ scene.label }}</span>
          </div>
        </q-btn>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import type {
  ObsSceneWindowCommand,
  ObsSceneWindowScene,
  ObsSceneWindowState,
} from 'src/types';

import {
  useBroadcastChannel,
  useWindowSize,
  watchImmediate,
} from '@vueuse/core';
import { useQuasar } from 'quasar';
import {
  OBS_SCENE_WINDOW_COMMAND_CHANNEL,
  OBS_SCENE_WINDOW_STATE_CHANNEL,
} from 'src/composables/useObsSceneWindowBridge';
import { computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';

// M³'s OBS scene window (see window-obs-scenes.ts): shows what the main
// window sends, and sends back what's picked. The main window does the
// scene switching itself, so its rules (no camera over media) apply the same here.

// Wider than this many times its height, the window lays out as a strip.
const STRIP_ASPECT_RATIO = 2.4;

const { locale, t } = useI18n();
const $q = useQuasar();

const { data: state } = useBroadcastChannel<
  ObsSceneWindowState,
  ObsSceneWindowState
>({ name: OBS_SCENE_WINDOW_STATE_CHANNEL });

const { post } = useBroadcastChannel<
  ObsSceneWindowCommand,
  ObsSceneWindowCommand
>({ name: OBS_SCENE_WINDOW_COMMAND_CHANNEL });

const send = (command: ObsSceneWindowCommand) => {
  post(command);
};

const { height, width } = useWindowSize();
const isStrip = computed(
  () => height.value > 0 && width.value / height.value > STRIP_ASPECT_RATIO,
);

const isConnected = computed(() => state.value?.connection === 'connected');

const connectionLabel = computed(() =>
  isConnected.value ? t('obsStudio') : t('obs-not-connected-short'),
);

const liveLabel = computed(() => state.value?.live ?? '—');

const hint = computed(() => {
  const next = state.value?.next;
  return next ? t('obs-next-after-media', { scene: next.label }) : '';
});

const sceneIcon = (scene: ObsSceneWindowScene) => {
  if (scene.missing) return 'mmm-warning';
  if (state.value?.hideIcons) return undefined;
  if (scene.kind === 'camera') return 'mmm-stage-scene';
  if (scene.kind === 'media') return 'mmm-media-scene';
  if (scene.kind === 'image') return 'mmm-pip-scene';
  return undefined;
};

const sceneColor = (scene: ObsSceneWindowScene) =>
  scene.missing ? 'negative' : 'primary';

const sceneClass = (scene: ObsSceneWindowScene) => ({
  'obs-scenes__scene--next':
    !!state.value?.next && state.value.next.sceneId === scene.id,
});

onMounted(() => {
  send({ type: 'ready' });
});

watchImmediate(
  () => state.value?.locale,
  (newLocale) => {
    if (newLocale) locale.value = newLocale;
  },
);

watchImmediate(
  () => state.value?.dark,
  (dark) => {
    if (dark !== undefined) $q.dark.set(dark);
  },
);
</script>

<style scoped lang="scss">
.obs-scenes {
  background: white;
  height: 100vh;
  font-size: 13px;
}

:global(body.body--dark .obs-scenes) {
  background: $dark-page;
}

.obs-scenes__title {
  -webkit-app-region: drag;
  border-bottom: 1px solid rgba($primary, 0.2);
  background: rgba($primary, 0.06);
  flex: none;
  height: 36px;
}

.obs-scenes__no-drag,
.obs-scenes__title .q-btn {
  -webkit-app-region: no-drag;
}

.obs-scenes__connection {
  font-size: 11px;
  opacity: 0.75;
}

.obs-scenes__dot {
  border-radius: 50%;
  display: inline-block;
  height: 8px;
  width: 8px;
}

.obs-scenes__body {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

// Tall: status on top, scenes, then recording at the bottom.
.obs-scenes__side {
  display: contents;
}

.obs-scenes__status {
  display: flex;
  gap: 6px;
  padding: 8px 10px 4px;
}

.obs-scenes__chip {
  background: rgba($primary, 0.06);
  border-radius: 8px;
  flex: 1;
  font-size: 11px;
  line-height: 1.3;
  min-width: 0;
  padding: 6px 8px;

  .text-weight-bold {
    font-size: 13px;
  }
}

.obs-scenes__chip-label {
  opacity: 0.8;
}

.obs-scenes__chip--live {
  background: rgba($negative, 0.1);

  .obs-scenes__chip-label {
    color: $negative;
    opacity: 1;
  }
}

.obs-scenes__chip--next {
  background: rgba($warning, 0.14);
}

.obs-scenes__hint {
  color: darken($warning, 15%);
  font-size: 11px;
  padding: 2px 12px 4px;
}

.obs-scenes__recording {
  border-top: 1px solid rgba($primary, 0.2);
  order: 2;
  padding: 8px 10px 10px;
}

.obs-scenes__grid {
  align-content: start;
  display: grid;
  flex: 1;
  gap: 8px 5px;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  min-height: 0;
  order: 1;
  overflow-y: auto;
  padding: 8px 10px 10px;
}

.obs-scenes__question {
  flex: 1;
  min-height: 0;
  min-width: 0;
  order: 1;
  overflow-y: auto;
}

.obs-scenes__scene {
  font-size: 12px;
  font-weight: 600;
  min-width: 0;
  position: relative;
}

.obs-scenes__scene--next {
  outline: 2px dashed $warning;
  outline-offset: 1px;
}

// Wide and short: status and recording on the left, scenes on the right.
.obs-scenes--strip {
  .obs-scenes__body {
    flex-direction: row;
  }

  .obs-scenes__side {
    border-right: 1px solid rgba($primary, 0.2);
    display: flex;
    flex: none;
    flex-direction: column;
    width: 200px;
  }

  .obs-scenes__status {
    flex-direction: column;
  }

  .obs-scenes__recording {
    border-top: none;
    margin-top: auto;
  }
}
</style>
