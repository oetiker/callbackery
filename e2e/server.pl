#!/usr/bin/env perl
# Start CallBackery for the Playwright tests: a fresh config database with
# one user, the compiled test frontend from compiled/source, and the
# daemon on 127.0.0.1. The Playwright config starts this script.
#
# Usage: perl e2e/server.pl [port]

use strict;
use warnings;
use FindBin;
use lib "$FindBin::RealBin/../thirdparty/lib/perl5";
use lib "$FindBin::RealBin/../lib";
use Mojo::File qw(path);
use CallBackery;

# The trace lines of development mode bury the test output.
$ENV{MOJO_LOG_LEVEL} //= 'info';

my $port = shift // $ENV{E2E_PORT} // 3999;
my $e2e  = path($FindBin::RealBin);
my $work = $e2e->child('work');
my $compiled = $e2e->child('compiled', 'source');

die "$compiled/index.html is missing; run 'pnpm run build' in e2e/ first\n"
    unless -f $compiled->child('index.html');

# A new database on every start, so every run begins in the same state.
$work->remove_tree if -d $work;
$work->make_path;
my $cfgFile = $work->child('callbackery.cfg');
$cfgFile->spew(<<"CFG");
*** BACKEND ***
cfg_db = @{[ $work->child('config.db') ]}
sesame_user = e2e-sesame-unused

*** FRONTEND ***
title = CallBackery E2E
company_name = CallBackery
company_url = https://github.com/oetiker/callbackery

*** PLUGIN: Users ***
module = Users
tab-name = Users
CFG
$ENV{CALLBACKERY_CONF} = $cfgFile->to_string;

my $app = CallBackery->new;

# With no user in the database CallBackery skips the login screen, so the
# test user exists before the first request: login "e2e", password
# "e2e-password", with the admin right.
my $db = $app->database;
my $userId = $db->updateOrInsertData('cbuser', {
    login    => 'e2e',
    given    => 'End',
    family   => 'To End',
    password => $app->userObject->hashPassword('e2e-password'),
});
$db->updateOrInsertData('cbuserright', {
    cbuser  => $userId,
    cbright => $db->fetchValue('cbright', {key => 'admin'}, 'id'),
});

unshift @{$app->static->paths}, $compiled->to_string;
$app->routes->get('/' => sub { shift->reply->static('index.html') });

$app->start('daemon', '-m', 'development', '-l', "http://127.0.0.1:$port");
