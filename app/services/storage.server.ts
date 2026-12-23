/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { createHmac } from 'crypto'

// The router has already decoded the path once. Any segment that still
// contains encoding is rejected.
const isEncoded = (segment: string): boolean => segment.includes('%')

const isSafeSegment = (segment: string): boolean =>
  !isEncoded(segment) &&
  segment !== '' &&
  segment !== '.' &&
  segment !== '..' &&
  // Reject control characters and other attempts to escape
  !/[\\\p{Cc}]/u.test(segment)

/**
 * Parses the remaining splat path that is used to reference RFD images and attachments
 */
export class RfdFilePath {
  readonly #segments: string[]

  private constructor(segments: string[]) {
    this.#segments = segments
  }

  /**
   * The path must already be decoded. The router does this for route params
   * and anything remaining that is encoded is treated as invalid.
   */
  static parse(path: string | undefined): RfdFilePath | null {
    const segments = (path ?? '').split('/')
    return segments.every(isSafeSegment) ? new RfdFilePath(segments) : null
  }

  /** The path with each segment encoded for use in a URL. */
  toUrlPath(): string {
    return this.#segments.map(encodeURIComponent).join('/')
  }

  toString(): string {
    return this.#segments.join('/')
  }
}

export function getExpiringRfdFileUrl(
  rfdNumber: number,
  file: RfdFilePath,
  ttlInSeconds: number,
): string {
  const expiration = Math.floor(Date.now() / 1000) + ttlInSeconds
  const storageUrl = process.env.STORAGE_URL
  const signingKey = process.env.STORAGE_KEY
  const signingKeyName = process.env.STORAGE_KEY_NAME
  const url = `${storageUrl}/rfd/${rfdNumber}/latest/${file.toUrlPath()}`

  return signUrl(url, expiration, signingKey, signingKeyName)
}

// The signing process is described by https://cloud.google.com/cdn/docs/using-signed-urls#programmatically_creating_signed_urls
// The url must already be encoded. It is signed exactly as it is given.
export function signUrl(
  encodedUrl: string,
  expiration: number,
  signingKey: string | undefined,
  signingKeyName: string | undefined,
): string {
  if (!signingKey) {
    throw new Error('Unable to generate image urls without a SIGNING_KEY configured')
  }

  if (!signingKeyName) {
    throw new Error('Unable to generate image urls without a SIGNING_KEY_NAME configured')
  }

  const key = Buffer.from(signingKey, 'base64')

  const urlToSign = `${encodedUrl}?Expires=${expiration}&KeyName=${signingKeyName}`
  const sig = createHmac('sha1', key).update(urlToSign).digest('base64')
  const cleanedSignature = sig.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')

  return `${urlToSign}&Signature=${cleanedSignature}`
}
