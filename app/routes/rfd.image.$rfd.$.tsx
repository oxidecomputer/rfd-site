/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */

import { redirect, type LoaderFunctionArgs } from 'react-router'

import { authenticate, logoutOnAuthError } from '~/services/auth.server'
import { fetchLocalImage, isLocalMode } from '~/services/rfd.local.server'
import { fetchRfd } from '~/services/rfd.server'
import { getExpiringRfdFileUrl, RfdFilePath } from '~/services/storage.server'
import { parseRfdNum } from '~/utils/parseRfdNum'

export async function loader({ request, url, params }: LoaderFunctionArgs) {
  const rfdNumber = parseRfdNum(params['rfd'])
  const file = RfdFilePath.parse(params['*'])

  if (!rfdNumber || !file) throw new Response('Not Found', { status: 404 })

  if (isLocalMode()) {
    const localImage = fetchLocalImage(rfdNumber, file.toString())
    if (!localImage) {
      throw new Response('Unable to retrieve image', { status: 500 })
    }

    const fileExt = file.toString().split('.').pop()

    let type = fileExt
    if (fileExt === 'svg') {
      type = 'svg+xml'
    }

    return new Response(new Uint8Array(localImage), {
      headers: {
        'Content-Type': `image/${type}`,
      },
    })
  } else {
    const user = await authenticate(request)
    const remoteRfd = await logoutOnAuthError(request, url, () => fetchRfd(rfdNumber, user))

    // If the user can read the RFD than they can access the images in the RFD
    if (remoteRfd) {
      // Default expiration of one day. The intention here is to provide a window of time that allows
      // for daily usage of the site, but does not allow for indefinite access
      const defaultExpiration = 24 * 60 * 60

      return redirect(getExpiringRfdFileUrl(rfdNumber, file, defaultExpiration))
    } else {
      throw new Response('Forbidden', {
        status: 403,
      })
    }
  }
}
