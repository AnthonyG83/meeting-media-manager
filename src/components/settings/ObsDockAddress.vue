<template>
  <div v-if="url">
    <div class="text-caption text-dark-grey q-mb-xs">
      {{ t(jwconf ? 'jwconf-dock-how-to' : 'obs-dock-how-to') }}
    </div>
    <div class="row items-center no-wrap q-gutter-x-sm">
      <code class="col ellipsis">{{ url }}</code>
      <q-btn
        :aria-label="t('timer-remote-copy')"
        dense
        flat
        icon="mmm-link"
        round
        size="sm"
        @click="copyUrl"
      >
        <q-tooltip :delay="500">{{ t('timer-remote-copy') }}</q-tooltip>
      </q-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { copyToClipboard } from 'quasar';
import { errorCatcher } from 'src/helpers/error-catcher';
import { createTemporaryNotification } from 'src/helpers/notifications';
import { getObsDockPort, getObsDockUrl } from 'src/utils/obs-dock';
import { useAppSettingsStore } from 'stores/app-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

// What to paste into OBS Studio's Custom Browser Docks.

const { jwconf } = defineProps<{
  /** The JWConf dock's address, not the scene dock's. */
  jwconf?: boolean;
}>();

const { t } = useI18n();
const { currentSettings } = storeToRefs(useCurrentStateStore());
const { obsDockToken } = storeToRefs(useAppSettingsStore());

const url = computed(() => {
  const port = getObsDockPort(currentSettings.value);
  if (!port || !obsDockToken.value) return '';
  if (jwconf && !currentSettings.value?.jwconfDock) return '';
  const address = getObsDockUrl(port, obsDockToken.value);
  return jwconf ? `${address}jwconf` : address;
});

const copyUrl = async () => {
  try {
    await copyToClipboard(url.value);
    createTemporaryNotification({
      group: 'obs-dock',
      icon: 'mmm-link',
      message: t('timer-remote-copied'),
      type: 'positive',
    });
  } catch (error) {
    errorCatcher(error, { contexts: { fn: { name: 'copyObsDockUrl' } } });
  }
};
</script>
