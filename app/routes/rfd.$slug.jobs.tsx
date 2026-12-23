/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, you can obtain one at https://mozilla.org/MPL/2.0/.
 *
 * Copyright Oxide Computer Company
 */
import { data, type LoaderFunctionArgs } from 'react-router'

import { authenticate, logoutOnAuthError } from '~/services/auth.server'
import { fetchRfdJobs } from '~/services/rfd.server'
import { parseRfdNum } from '~/utils/parseRfdNum'

export async function loader({ request, url, params }: LoaderFunctionArgs) {
  const rfdNumber = parseRfdNum(params.slug)

  if (!rfdNumber) {
    return data({ error: 'Invalid RFD number' }, { status: 400 })
  }

  const user = await authenticate(request)
  const jobs = await logoutOnAuthError(request, url, () => fetchRfdJobs(rfdNumber, user))

  return data(jobs)
}
