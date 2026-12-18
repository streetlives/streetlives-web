import { fetchAuthSession } from 'aws-amplify/auth';
import config from '../config';

const getIdToken = () => {
  if (config.disableAuth) {
    return Promise.resolve(null);
  }

  return fetchAuthSession()
    .then(({ tokens }) => (tokens ? tokens.idToken : null))
    .catch(() => null);
};

export const getAuthToken = () => getIdToken().then(idToken => idToken && idToken.toString());

// The production Cognito pool spells the organization-ownership claim
// "custom:organizations", while streetlives-api and the newer staging pool
// spell it "custom:orgs". Reading both spellings only widens which tokens the
// browser accepts; the browser never writes either claim. When both are
// present the production spelling wins, so production behavior is unchanged.
export const readOrganizationClaim = (payload) => {
  const organizationsStr = (payload && payload['custom:organizations']) ||
    (payload && payload['custom:orgs']);

  if (!organizationsStr || !organizationsStr.length) {
    return null;
  }

  return organizationsStr.split(',');
};

export const getUserOrganizations = () => getIdToken()
  .then((idToken) => {
    if (!idToken) {
      return null;
    }

    return readOrganizationClaim(idToken.payload);
  });

export const isUserAdmin = () => getIdToken()
  .then((idToken) => {
    if (!idToken) {
      return null;
    }

    const groups = idToken.payload['cognito:groups'];

    return !!groups && groups.indexOf(config.adminGroupName) !== -1;
  });
