// Audio alerts are permanently disabled across the application.
export function playSoundAlert(
  _type: 'start' | 'stop' | 'signal' | 'warning' | 'win' | 'loss' = 'signal'
): void {
  return;
}
