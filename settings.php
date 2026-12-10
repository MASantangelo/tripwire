<?php
// Version
define('VERSION_TAG', '2.1');

$gitDirectory = __DIR__ . '/.git';
$headFile = $gitDirectory . '/HEAD';
$gitHash = is_readable($headFile) ? trim((string) file_get_contents($headFile)) : '';

if (strpos($gitHash, 'ref: ') === 0) {
	$ref = substr($gitHash, 5);
	$refFile = $gitDirectory . '/' . $ref;
	$gitHash = is_readable($refFile) ? trim((string) file_get_contents($refFile)) : '';
	// `git gc` / `git pack-refs` move the branch into packed-refs; without
	// this the commit (and with it cache-busting) would silently disappear.
	if ($gitHash === '' && is_readable($gitDirectory . '/packed-refs')) {
		foreach (file($gitDirectory . '/packed-refs', FILE_IGNORE_NEW_LINES) as $line) {
			if (preg_match('/^([0-9a-f]{40}) (\S+)$/i', $line, $m) && $m[2] === $ref) {
				$gitHash = $m[1];
				break;
			}
		}
	}
}

// Short commit, or '' when deployed by copy with no .git.
define('GIT_COMMIT', preg_match('/^[0-9a-f]{40}$/i', $gitHash) ? substr($gitHash, 0, 7) : '');

// LOCAL_MODIFIED (config.php, optional): set by a site that changes code on
// top of a commit. It is added to the cache key, so browsers pick up those
// changes, and the version shown says "modified".
$localModified = defined('LOCAL_MODIFIED') && preg_match('/^[A-Za-z0-9._-]{1,20}$/', (string) LOCAL_MODIFIED) ? (string) LOCAL_MODIFIED : '';

// Deployed by copy, with no .git, the tag is the cache key -- 'unknown' would
// never change and cache-busting would stop.
define('VERSION', (GIT_COMMIT !== '' ? GIT_COMMIT : VERSION_TAG) . ($localModified !== '' ? '-' . $localModified : ''));

// What the pages show: "2.1 · 1a2b3c4", plus " · modified" for local changes.
define('VERSION_LABEL', VERSION_TAG . (GIT_COMMIT !== '' ? ' · ' . GIT_COMMIT : '') . ($localModified !== '' ? ' · modified' : ''));
define('VERSION_DETAIL', 'Tripwire ' . VERSION_TAG . (GIT_COMMIT !== '' ? ', commit ' . GIT_COMMIT : '') . ($localModified !== '' ? ', with local changes (' . $localModified . ')' : ''));
