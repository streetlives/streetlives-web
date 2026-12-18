import { readOrganizationClaim } from './auth';

describe('readOrganizationClaim', () => {
  it('reads the production spelling, custom:organizations', () => {
    expect(readOrganizationClaim({
      'custom:organizations': 'org-1,org-2',
    })).toEqual(['org-1', 'org-2']);
  });

  it('falls back to custom:orgs, the streetlives-api / staging-pool spelling', () => {
    expect(readOrganizationClaim({
      'custom:orgs': 'org-3',
    })).toEqual(['org-3']);
  });

  it('lets the production spelling win when both are present', () => {
    expect(readOrganizationClaim({
      'custom:organizations': 'org-1',
      'custom:orgs': 'org-other',
    })).toEqual(['org-1']);
  });

  it('returns null when the claim is empty or absent', () => {
    expect(readOrganizationClaim({})).toBeNull();
    expect(readOrganizationClaim({ 'custom:organizations': '' })).toBeNull();
    expect(readOrganizationClaim({ 'custom:orgs': '' })).toBeNull();
    expect(readOrganizationClaim(null)).toBeNull();
  });
});
