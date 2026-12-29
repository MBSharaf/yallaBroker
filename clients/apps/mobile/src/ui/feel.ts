import * as Haptics from 'expo-haptics';

const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Notice } = Haptics;

/** `pick`: something was chosen. `tap`: a main button. `done`: it worked. `wrong`: it did not. `careful`: before something that cannot be taken back. */
const PLAY = {
  pick: () => Haptics.selectionAsync(),
  tap: () => Haptics.impactAsync(Impact.Light),
  done: () => Haptics.notificationAsync(Notice.Success),
  wrong: () => Haptics.notificationAsync(Notice.Error),
  careful: () => Haptics.notificationAsync(Notice.Warning),
};

/** A short touch in the hand. A phone without the motor, or with it turned off, does nothing. */
export function feel(kind: keyof typeof PLAY) {
  PLAY[kind]().catch(() => undefined);
}
