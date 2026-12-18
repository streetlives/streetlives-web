import awsExports, { buildCognitoConfig } from './aws-exports';

// The production resources this module has always carried. These are asserted
// literally (not read back from the module) so a regression that swaps in a
// different pool, or adds/removes a key, fails loudly.
const PRODUCTION_CONFIG = {
  Auth: {
    Cognito: {
      identityPoolId: 'us-east-1:fbb09891-723a-48db-80ac-facd1ca9ec4b',
      userPoolId: 'us-east-1_EvBbozIjd',
      userPoolClientId: 'kpd58387a2f9e4fe1d42sfd1q',
    },
  },
};

describe('buildCognitoConfig', () => {
  it('returns the exact production config when no REACT_APP_COGNITO_* variables are set', () => {
    expect(buildCognitoConfig({})).toEqual(PRODUCTION_CONFIG);
  });

  it('returns the staging config with no identityPoolId when the user pool pair is set', () => {
    const config = buildCognitoConfig({
      REACT_APP_COGNITO_USER_POOL_ID: 'us-east-1_StagingPool',
      REACT_APP_COGNITO_USER_POOL_CLIENT_ID: 'staging-client-id',
    });

    expect(config).toEqual({
      Auth: {
        Cognito: {
          userPoolId: 'us-east-1_StagingPool',
          userPoolClientId: 'staging-client-id',
        },
      },
    });
    expect(config.Auth.Cognito).not.toHaveProperty('identityPoolId');
  });

  it('throws when the user pool id is set without the client id', () => {
    expect(() => buildCognitoConfig({
      REACT_APP_COGNITO_USER_POOL_ID: 'us-east-1_StagingPool',
    })).toThrow(/REACT_APP_COGNITO_USER_POOL_ID/);
    expect(() => buildCognitoConfig({
      REACT_APP_COGNITO_USER_POOL_ID: 'us-east-1_StagingPool',
    })).toThrow(/REACT_APP_COGNITO_USER_POOL_CLIENT_ID/);
  });

  it('throws when the client id is set without the user pool id', () => {
    expect(() => buildCognitoConfig({
      REACT_APP_COGNITO_USER_POOL_CLIENT_ID: 'staging-client-id',
    })).toThrow(/REACT_APP_COGNITO_USER_POOL_CLIENT_ID/);
    expect(() => buildCognitoConfig({
      REACT_APP_COGNITO_USER_POOL_CLIENT_ID: 'staging-client-id',
    })).toThrow(/REACT_APP_COGNITO_USER_POOL_ID/);
  });

  it('throws when the identity pool is set without the user pool pair', () => {
    expect(() => buildCognitoConfig({
      REACT_APP_COGNITO_IDENTITY_POOL_ID: 'us-east-1:staging-identity-pool',
    })).toThrow(/REACT_APP_COGNITO_IDENTITY_POOL_ID/);
    expect(() => buildCognitoConfig({
      REACT_APP_COGNITO_IDENTITY_POOL_ID: 'us-east-1:staging-identity-pool',
    })).toThrow(/REACT_APP_COGNITO_USER_POOL_ID/);
  });

  it('includes the identity pool when it is set alongside the user pool pair', () => {
    expect(buildCognitoConfig({
      REACT_APP_COGNITO_USER_POOL_ID: 'us-east-1_StagingPool',
      REACT_APP_COGNITO_USER_POOL_CLIENT_ID: 'staging-client-id',
      REACT_APP_COGNITO_IDENTITY_POOL_ID: 'us-east-1:staging-identity-pool',
    })).toEqual({
      Auth: {
        Cognito: {
          identityPoolId: 'us-east-1:staging-identity-pool',
          userPoolId: 'us-east-1_StagingPool',
          userPoolClientId: 'staging-client-id',
        },
      },
    });
  });
});

describe('default export', () => {
  it('builds the configuration from process.env', () => {
    // CRA inlines REACT_APP_* variables at module build time; the default
    // export is whatever the build-time environment produced.
    expect(awsExports).toEqual(buildCognitoConfig(process.env));
  });

  it('is exactly the production config when no REACT_APP_COGNITO_* variables are set', () => {
    // The test environment sets none of them, so the default export must be
    // byte-for-byte the configuration this module has always produced.
    expect(awsExports).toEqual(PRODUCTION_CONFIG);
  });
});
