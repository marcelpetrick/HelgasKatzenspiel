// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** No greeting from Babylon's engine in the test output; its warnings and errors still show. */
import { Logger } from '@babylonjs/core/Misc/logger';

Logger.LogLevels = Logger.WarningLogLevel | Logger.ErrorLogLevel;
