import test from 'node:test';
import assert from 'node:assert/strict';
import { getOwnedCloudinaryPublicId } from '../src/services/imageStorage.js';

test('only extracts public IDs scoped to the expected Cloudinary owner folder', () => {
  const ownerFolder = 'staynest/listings/listing-123';
  const ownImage = 'https://res.cloudinary.com/staynest/image/upload/v12345/staynest/listings/listing-123/photo.jpg';
  const otherListingImage = 'https://res.cloudinary.com/staynest/image/upload/v12345/staynest/listings/listing-456/photo.jpg';
  const prefixLookalike = 'https://res.cloudinary.com/staynest/image/upload/v12345/staynest/listings/listing-123-evil/photo.jpg';
  const otherHost = 'https://res.cloudinary.com.attacker.test/staynest/image/upload/v12345/staynest/listings/listing-123/photo.jpg';

  assert.equal(getOwnedCloudinaryPublicId(ownImage, ownerFolder), `${ownerFolder}/photo`);
  assert.equal(getOwnedCloudinaryPublicId(otherListingImage, ownerFolder), null);
  assert.equal(getOwnedCloudinaryPublicId(prefixLookalike, ownerFolder), null);
  assert.equal(getOwnedCloudinaryPublicId(otherHost, ownerFolder), null);
  assert.equal(getOwnedCloudinaryPublicId('http://res.cloudinary.com/staynest/image/upload/photo.jpg', ownerFolder), null);
});
