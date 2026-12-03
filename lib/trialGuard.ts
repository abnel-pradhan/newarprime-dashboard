export interface TrialCheckProfile {
  package_name?: string | null;
  plan_expires_at?: string | null;
}

export function isFreeTrialExpiredProfile(
  profile: TrialCheckProfile | null | undefined
): boolean {
  if (!profile) return false;
  const pkg = (profile.package_name || '').toLowerCase();
  return (
    pkg === 'free' &&
    Boolean(profile.plan_expires_at) &&
    new Date(profile.plan_expires_at as string) < new Date()
  );
}
