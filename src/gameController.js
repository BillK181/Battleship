import { renderBoard, renderShips, renderShipsToSink, renderWinner, renderRandomPlacement, renderGameMode, renderAttackMode } from "./dom"
import { makeShips } from "./Ship"
import { ComputerPlayer } from './Player';


function centerScreen() {
    const pageContainer = document.querySelector('.page-container');

    requestAnimationFrame(() => {
        const left = (pageContainer.scrollWidth - window.innerWidth) / 2;

        window.scrollTo({
            left: Math.max(0, left),
            behavior: 'instant'
        });
    });
}

function zoomOut() {
    const pageContainer = document.querySelector('.page-container');

    // Reset zoom before measuring
    pageContainer.style.zoom = '1';

    requestAnimationFrame(() => {

        // Calculate how much the page needs to shrink
        const scaleX = window.innerWidth / pageContainer.scrollWidth;
        const scaleY = window.innerHeight / pageContainer.scrollHeight;

        const scale = Math.min(scaleX, scaleY, 1);

        // Apply zoom
        pageContainer.style.zoom = scale;

        // Center the page AFTER zoom has been applied
        requestAnimationFrame(() => {
            const left = (pageContainer.scrollWidth - window.innerWidth) / 2;

            window.scrollTo({
                left: Math.max(0, left),
                behavior: 'instant'
            });
        });
    });
}


function animateTorpedo(startElement, targetElement, cannon, isMega = false, verticalOffset = 0) {

    fireCannon(cannon);

    const torpedo = document.querySelector('#torpedo');

    // Make mega attack torpedoes larger
    torpedo.style.width = isMega ? '80px' : '50px';
    torpedo.style.height = 'auto';

    return new Promise((resolve) => {

        const start = startElement.getBoundingClientRect();
        const target = targetElement.getBoundingClientRect();

        const startX = start.left + start.width / 2;
        const startY = start.top + start.height / 2 + verticalOffset;

        const targetX = target.left + target.width / 2;
        const targetY = target.top + target.height / 2;

        torpedo.style.display = 'block';
        torpedo.style.left = `${startX}px`;
        torpedo.style.top = `${startY}px`;

        const angle = Math.atan2(
            targetY - startY,
            targetX - startX
        ) * (180 / Math.PI);

        torpedo.style.transform = `rotate(${angle}deg)`;

        const animation = torpedo.animate([
            {
                left: `${startX}px`,
                top: `${startY}px`,
                opacity: 0,
                scale: 0.5
            },
            {
                opacity: 1,
                scale: 1.3,
                offset: 0.15
            },
            {
                left: `${targetX}px`,
                top: `${targetY}px`,
                opacity: 1,
                scale: 1
            }
        ], {
            duration: 650,
            easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)'
        });

        animation.onfinish = () => {
            torpedo.style.display = 'none';
            resolve();
        };
    });
}


function animateImpact(targetElement, isHit, isMega = false) {

    // Create a separate impact element for every animation
    const impact = document.createElement('div');

    impact.style.position = 'fixed';
    impact.style.borderRadius = '50%';
    impact.style.pointerEvents = 'none';
    impact.style.zIndex = '1001';

    // Make mega attack impacts larger
    impact.style.width = isMega ? '60px' : '20px';
    impact.style.height = isMega ? '60px' : '20px';

    const target = targetElement.getBoundingClientRect();

    const x = target.left + target.width / 2;
    const y = target.top + target.height / 2;

    impact.style.left = `${x}px`;
    impact.style.top = `${y}px`;

    impact.style.background = isHit ? '#ff4500' : '#00bfff';

    impact.style.boxShadow = isHit
        ? (isMega ? '0 0 35px 25px orange' : '0 0 15px 10px orange')
        : (isMega ? '0 0 35px 25px deepskyblue' : '0 0 15px 10px deepskyblue');

    document.querySelector('.page-container').appendChild(impact);

    const animation = impact.animate([
        { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 1 },
        { transform: 'translate(-50%, -50%) scale(3)', opacity: 0 }
    ], {
        duration: 500,
        easing: 'ease-out'
    });

    animation.onfinish = () => {
        impact.remove();
    };
}


async function animateMegaAttack(startBoard, targetBoard, results, cannon) {

    if (!results || results.length === 0) return;

    // The first result is the center of the mega attack
    const [row, column] = results[0].location;

    // Find the center square
    const centerSquare = targetBoard.querySelector(
        `[data-row="${row}"][data-column="${column}"]`
    );

    if (!centerSquare) return;

    // Charge the cannon
    await chargeCannon(cannon);

    // Fire the larger torpedo
    await animateTorpedo(cannon, centerSquare, cannon, true);

    // Animate each square affected by the mega attack
    for (const result of results) {

        // Skip squares that were already attacked
        if (result.isHit === null) continue;

        const [row, column] = result.location;

        const targetSquare = targetBoard.querySelector(
            `[data-row="${row}"][data-column="${column}"]`
        );

        if (targetSquare) {
            animateImpact(targetSquare, result.isHit, true);
        }

        // Slight delay between each impact
        await new Promise(resolve => setTimeout(resolve, 70));
    }
}

function fireCannon(cannon) {

    if (!cannon) {
        console.error('Cannon is missing!');
        return;
    }

    cannon.classList.remove('fire');

    void cannon.offsetWidth;

    cannon.classList.add('fire');
}

async function chargeCannon(cannon) {

    // Start the charging animation
    cannon.classList.remove('charging');
    void cannon.offsetWidth;
    cannon.classList.add('charging');

    // Wait for the animation to finish
    await new Promise(resolve => setTimeout(resolve, 1200));

    // Remove the charging animation
    cannon.classList.remove('charging');
}



function gameController(startGame) {

    // ------------------------------------------
    // Variables
    // ------------------------------------------

    // Players
    let player1;
    let player2;
    let currentPlayer;
    let otherPlayer;


    // Player DOM elements
    let currentPlayerElement;
    let otherPlayerElement;


    // Ships
    let ships1;
    let ships2;
    let ships;
    let showShips;
    // Selected ship
    let selectedShip;
    let selectedShipElement;
    // Selected direction for ship
    let direction;

    let totalShips1;
    let totalShips2;

    let ships1Remaining;
    let ships2Remaining;

    let computerShipsRemaining;

    let newComputerShipsRemaining;

    // Game settings
    let gameMode;
    let attackMode;

    // Mega attacks
    let player1MegaAttack = false;
    let player2MegaAttack = false;

    let computerMegaAttack;


    // Game state
    let gameStarted = false;
    let gameOver = false;
    let switchingPlayers = false;
    let confirmPlacementCount = 0;


    // Turn tracking
    let turnNumber = 1;
    let timesAttacked = 0;


    // Timers
    const lastShipDelay = 5000;
    const turnSwitchDelay = 600;
    let countdown;
    let playerSwitchTimeout;


    // ------------------------------------------
    // DOM ELEMENT REFERENCES
    // ------------------------------------------

    // Customize Game
    const customPopup = document.querySelector('#game-start-popup');
    const startButton = document.querySelector('#start')

    // Game boards
    const board1 = document.querySelector('#player1-board');
    const board2 = document.querySelector('#player2-board');

    // Ship elements
    const shipsContainer = document.querySelector('#ships-container');
    const randomPlacementContainer = document.querySelector('#random-placement-container');
    const confirmPlacementButton = document.querySelector('#confirm-placement');

    // Game mode selection
    const gameModeElement = document.querySelector('#game-mode');
    const pvpButton = document.querySelector('#pvp');
    const pvcButton = document.querySelector('#pvc');

    // Game status
    const winnerElement = document.querySelector('#winner');

    // Turn switching
    const turnPopup = document.querySelector('#turn-switch-popup');
    const turnMessage = document.querySelector('#turn-message');
    const continueButton = document.querySelector('#continue-game');
    const placementMessage = document.querySelector('#placement-message');

    // Attacks remaining
    const attacksRemaining = document.querySelector('#attacks-remaining');
    const attackCount = document.querySelector('#count');
    const attacksLabel = document.querySelector('.attacks-label');

    // Game settings
    const countdownElement = document.querySelector('#countdown');
    const attackModeElement = document.querySelector('#attack-mode');

    const player1Cannon = document.querySelector('#player1-cannon');
    const player2Cannon = document.querySelector('#player2-cannon');


    // ------------------------------------------
    // Game Initialization
    // ------------------------------------------

    // Initialize the selected game mode
    function initializeGame(selectedGameMode) {

        // Clear previous game timers
        clearInterval(countdown);
        clearTimeout(playerSwitchTimeout);

        // Create players and ships
        const game = startGame(selectedGameMode);

        player1 = game.player1;
        player2 = game.player2;

        ships1 = game.ships1;
        ships2 = game.ships2;

        totalShips1 = ships1.length;
        totalShips2 = ships2.length;

        // Set initial player and board references
        currentPlayer = player1;
        otherPlayer = player2;

        currentPlayerElement = board1;
        otherPlayerElement = board2;

        ships = ships1;

        ships1Remaining = totalShips1;
        ships2Remaining = totalShips2;

        computerShipsRemaining = totalShips2;

        newComputerShipsRemaining = computerShipsRemaining;


        // Set game settings
        gameMode = selectedGameMode;

        player1.showShips = true;
        player2.showShips = false;

        // Hide game mode selection
        gameModeElement.style.display = 'none';

        // Reset game state
        gameStarted = false;
        gameOver = false;

        player1MegaAttack = false;
        player2MegaAttack = false;

        computerMegaAttack = false;

        turnNumber = 1;
        timesAttacked = 0;
        confirmPlacementCount = 0;
        switchingPlayers = false;
    }

    // -----------------------------------------------------
    // Ship Movement
    // -----------------------------------------------------


    // Ship selection
    function shipClick(event){
        // Ignore clicks on direction buttons
        if (event.target.closest('[data-direction]')) return;

        // Find and assign ship that was clicked
        const shipElement = event.target.closest('.ships');

        // Check that the ship was clicked
        if (!shipElement) return;

        // Remove selected class from previously selected ship
        if (selectedShipElement) {
            selectedShipElement.classList.remove('selected');
        }

        // Get ship's index from data attribute
        const index = parseInt(shipElement.dataset.index);

        // Check if there is a ship at the index in the array
        if (ships[index] === undefined) return;

        // Assign selected ship to selectedShip
        selectedShip = ships[index]

        // Store the selected ship's HTML element
        selectedShipElement = shipElement;

        // Add selected class to clicked ship
        shipElement.classList.add('selected');
    }


    // Ship direction selection
    function directionClick(event) {

        // Find the closest direction button
        const directionButton = event.target.closest('[data-direction]');

        // Return if no direction button
        if (!directionButton) return;

        // Remove previous direction selection
        const buttons = shipsContainer.querySelectorAll('[data-direction]');
        buttons.forEach(button => button.classList.remove('selected'));

        // Set new direction
        direction = directionButton.dataset.direction;
        directionButton.classList.add('selected')
    }


    // Place ship on board
    function humanPlaceShip(event){

        const currentPlayerShipCount = currentPlayer === player1 ? totalShips1 : totalShips2;
        const otherPlayerShipCount = otherPlayer === player1 ? totalShips1 : totalShips2;

        // CHECKS

        // Check for current player
        if (!currentPlayer) return;

        if (currentPlayer.gameboard.ships.length >= currentPlayerShipCount) return;

        // Check if clicked element has a row and column
        if(event.target.dataset.row === undefined || event.target.dataset.column === undefined) return;

        // Check if ship has been selected
        if(selectedShip == undefined) return;

        // Check if direction has been selected
        if(direction == undefined) return;
           
        // Attempt to place the selected ship at the clicked coordinates
        if(currentPlayer.gameboard.placeShip(selectedShip, [parseInt(event.target.dataset.row), parseInt(event.target.dataset.column)], direction)){

            // Dont allow pickupship click event
            event.stopImmediatePropagation();
            
            // Find the ship's index in the ship's array
            const index = ships.indexOf(selectedShip);

            // Remove the placed ship from the available ships array
            ships.splice(index, 1);

            // Reset selected ship and direction
            selectedShip = undefined;
            direction = undefined;

            // Update the ships selection area and gameboard
            renderShips(ships, shipsContainer)
            renderBoard(currentPlayer.gameboard, currentPlayerElement, currentPlayer.showShips)

            // LAST SHIP
            if (currentPlayer.gameboard.ships.length === currentPlayerShipCount) {

                // Pvp
                if (gameMode === 'pvp') {

                    // Hide random ship placement button
                    if (otherPlayer.gameboard.ships.length === otherPlayerShipCount) {
                        randomPlacementContainer.style.display = 'none';
                    }

                    // Don't allow players to select while switching
                    switchingPlayers = true;

                    // Show confirmation screen
                    showCountdown()
                    showPlacementMessage();

                    // Switch timer for next player
                    playerSwitchTimeout = setTimeout(() => {

                        // Check if all 5 ships have been placed
                        if (currentPlayer.gameboard.ships.length === currentPlayerShipCount) {
                            confirmShipPlacement()
                        } else {
                            // When a player picks up a ship during coundown

                            // Allow player selections
                            switchingPlayers = false;

                            // Hide confirm placement button
                            confirmPlacementButton.style.display = 'none';
                        }

                        // Show random placement button only if game isnt starting
                        if (!gameStarted) {
                            randomPlacementContainer.style.display = 'flex';
                        }

                    }, lastShipDelay);

                } else {

                    showCountdown();
                    showPlacementMessage();

                    // Pvc
                    playerSwitchTimeout = setTimeout(() => {

                        // Hide random placement container
                        randomPlacementContainer.style.display = 'none';

                        placementMessage.style.display = 'none';

                        // Prevent ships from being picked up
                        gameStarted = true;

                        confirmPlacementButton.style.display = 'none';

                        if (attackMode === 'escalating attacks') {
                            showAttacksRemaining();
                        }
                    }, lastShipDelay);
                }
            }
        }
    }


    // Randomly place ships
    function randomShipPlacement() {

        const currentPlayerShipCount = currentPlayer === player1 ? totalShips1 : totalShips2;
        const otherPlayerShipCount = otherPlayer === player1 ? totalShips1 : totalShips2;

        // Don't allow after 5 ships are placed
        if (currentPlayer.gameboard.ships.length === currentPlayerShipCount) return;

        currentPlayer.randomPlacement(ships);
        renderShips(ships, shipsContainer);
        renderBoard(currentPlayer.gameboard, currentPlayerElement, currentPlayer.showShips);

        // Switch players once all five ships are placed
        if (currentPlayer.gameboard.ships.length === currentPlayerShipCount) {

            if (gameMode === 'pvp') {

                // Hide random placement once both players have placed ships
                if (otherPlayer.gameboard.ships.length ===  otherPlayerShipCount) {
                    randomPlacementContainer.style.display = 'none';
                }

                switchingPlayers = true;

                showCountdown();
                showPlacementMessage();

                const playerPlacing = currentPlayer;

                playerSwitchTimeout = setTimeout(() => {

                    if (playerPlacing.gameboard.ships.length === currentPlayerShipCount) {
                        confirmShipPlacement()
                    }

                    switchingPlayers = false;

                    if (!gameStarted) {
                        randomPlacementContainer.style.display = 'flex';
                    }

                    confirmPlacementButton.style.display = 'none';

                }, lastShipDelay);
            

            } else {

                showCountdown();
                showPlacementMessage();

                // Pvc
                    playerSwitchTimeout = setTimeout(() => {

                        // Hide random placement container
                        randomPlacementContainer.style.display = 'none';

                        placementMessage.style.display = 'none';

                        // Prevent ships from being picked up
                        gameStarted = true;

                        confirmPlacementButton.style.display = 'none';

                        if (attackMode === 'escalating attacks') {
                            showAttacksRemaining();
                        }

                    }, lastShipDelay);
            }
        }
    }

    
    // Show where ship is about to be placed
    function previewShip(event) {

        if (!currentPlayerElement) return;

        // Remove previous preview
        currentPlayerElement.querySelectorAll('.ship-preview').forEach(square => {
            square.classList.remove('ship-preview');
        });

        // Check if a ship and direction are selected
        if (!selectedShip || !direction) return;

        // Find the closest square to the pointer
        const square = event.target.closest('.square');

        // Return if no square found
        if (!square) return;

        // Get row and column of square being hovered over
        const row = parseInt(square.dataset.row);
        const column = parseInt(square.dataset.column);

        // Loop through each section of the selected ship
        for (let i = 0; i < selectedShip.length; i++) {

            // Start at the hovered square of each ship
            let previewRow = row;
            let previewColumn = column;

            // Adjust the row or column based on the selected direction
            if (direction === 'horizontal') {
                previewColumn += i;
            } else {
                previewRow += i;
            }

            // Find the board square matching the calculated coordinates
            const previewSquare = currentPlayerElement.querySelector(
                `[data-row="${previewRow}"][data-column="${previewColumn}"]`
            );

            // Add the preview class if the square exists on the board
            if (previewSquare) {
                previewSquare.classList.add('ship-preview');
            }
        }
    }


    // Pick up ship
    function pickUpShipFromBoard(event) {

        // Return if both players have all 5 ships on the board
        if (gameStarted) return;

        if (selectedShip !== undefined) return;

        // Return if no square was selected to pick a ship up from
        const square = event.target.closest('.square');
        if(!square) return;

        // Get row and column of square being hovered over
        const row = parseInt(square.dataset.row);
        const column = parseInt(square.dataset.column);

        // Get the ship object that is at the selected square on the board
        selectedShip = currentPlayer.gameboard.board[row][column];

        if(selectedShip !== null) {

            // Pick up ship if there is a ship at the square
            currentPlayer.gameboard.pickUpShip(selectedShip, [row, column])

            // Show random placement button again
            randomPlacementContainer.style.display = 'flex';

            placementMessage.style.display = 'none';
            
        } else {
            // Return if there is no ship object
            return
        }

        // Add picked up ship to ships array
        ships.push(selectedShip)
        
        // Clear selectedShip
        selectedShip = undefined

        // Stop countdown
        stopCountdown();

        // Render ships and boards
        renderShips(ships, shipsContainer)
        renderBoard(currentPlayer.gameboard, currentPlayerElement, currentPlayer.showShips )
    }


    // -----------------------------------------------------
    // Game States
    // -----------------------------------------------------

    // Player vs player selection
    function pvpClick() {

        // Clear winner message
        winnerElement.style.display = 'none';

        // Reset game if no gameboards
        if(player1 !== undefined && player1.gameboard !== undefined){
            resetGame();
        }

        // Initialize game
        initializeGame('pvp');

        // Show attack mode section
        renderAttackMode(attackModeElement);

        // Create escalating attacks and classic buttons
        document.querySelector('#escalating-attacks').addEventListener('click', escalatingAttacksClick);
        document.querySelector('#classic').addEventListener('click', classicClick);
    }

    
    // Player vs computer selection
    function pvcClick() {

        // Clear winner message
        winnerElement.style.display = 'none';

        // Reset game if no gameboards
        if(player1 !== undefined && player1.gameboard !== undefined){
            resetGame();
        }

        // Initialize game
        initializeGame('pvc');

        // Show attack mode section
        renderAttackMode(attackModeElement);

        // Create escalating attacks and classic buttons
        document.querySelector('#escalating-attacks').addEventListener('click', escalatingAttacksClick);
        document.querySelector('#classic').addEventListener('click', classicClick);
    }


    // Escalating attacks selection
    function escalatingAttacksClick(){
        // Declare attack mode
        attackMode = 'escalating attacks'

        // Show ships
        renderShips(ships1, shipsContainer);

        // Render boards
        renderBoard(player1.gameboard, board1, showShips)
        renderBoard(player2.gameboard, board2, false)

        zoomOut();

        if (player1.gameboard.size > 17) {
            zoomOut();
        } else {
            centerScreen();
        }

        centerScreen()

        attackModeElement.style.display = 'none';

        renderRandomPlacement(randomPlacementContainer);
        randomPlacementContainer.style.display = 'flex';
        randomPlacementContainer.querySelector('#random-placement').addEventListener('click', randomShipPlacement);
    }

    // Classic attacks selection
    function classicClick(){
        // Declare attack mode
        attackMode = 'classic'

        // Show ships
        renderShips(ships1, shipsContainer);

        // Render boards
        renderBoard(player1.gameboard, board1, showShips)
        renderBoard(player2.gameboard, board2, false)

        if (player1.gameboard.size > 17) {
            zoomOut();
        } else {
            centerScreen();
        }

        centerScreen();

        attackModeElement.style.display = 'none';

        renderRandomPlacement(randomPlacementContainer);
        randomPlacementContainer.style.display = 'flex';
        randomPlacementContainer.querySelector('#random-placement').addEventListener('click', randomShipPlacement);
    }


    // -----------------------------------------------------
    // Turn Change
    // -----------------------------------------------------



    // Switch current player
    function switchPlayers() {
        if (currentPlayer === player1) {
            currentPlayer = player2;
            otherPlayer = player1;
            currentPlayerElement = board2;
            otherPlayerElement = board1;
            ships = ships2;

        } else {
            currentPlayer = player1;
            otherPlayer = player2;
            currentPlayerElement = board1;
            otherPlayerElement = board2;
            ships = ships1;
        }

        let newShipsRemaining = 0;

        // Count the current player's remaining ships
        for (const ship of currentPlayer.gameboard.ships) {
            if (!ship.isSunk()) {
                newShipsRemaining += 1;
            }
        }

        // Check if the current player's ship was sunk
        if (currentPlayer === player1) {

            if (gameStarted && newShipsRemaining < ships1Remaining) {
                player1MegaAttack = true;
            }

            ships1Remaining = newShipsRemaining;

        } else {

            if (gameStarted && newShipsRemaining < ships2Remaining) {
                player2MegaAttack = true;
            }

            ships2Remaining = newShipsRemaining;
        }

        // Stop any existing countdown
        clearInterval(countdown);
        countdownElement.style.display = 'none';

        // Update ship visibility for the new turn
        player1.showShips = currentPlayer === player1;
        player2.showShips = currentPlayer === player2;

        // Redraw BOTH boards using their respective visibility settings
        renderBoard(player1.gameboard, board1, player1.showShips);
        renderBoard(player2.gameboard, board2, player2.showShips);
        renderShipsToSink(otherPlayer.gameboard.ships, shipsContainer);
    }


    // Reset game to begining state
    function resetGame(){

        // Reset game state
        gameStarted = false;
        gameOver = false;
        switchingPlayers = false;
        confirmPlacementCount = 0;
        turnNumber = 1;
        timesAttacked = 0;

        player1MegaAttack = false;
        player2MegaAttack = false;

        // Reset timers
        clearInterval(countdown);
        clearTimeout(playerSwitchTimeout);

        // Reset the text inside the winner popup
        winnerElement.innerHTML = '';

        // Reset placement UI
        placementMessage.style.display = 'none';
        confirmPlacementButton.style.display = 'none';
        countdownElement.style.display = 'none';
        attacksRemaining.style.display = 'none';

        // Show game mode selection
        gameModeElement.style.display = 'flex';
        randomPlacementContainer.style.display = 'none';
        attackModeElement.style.display = 'flex';
    }


    // Begin countdown clock
    function startCountdown(duration) {

        // Stop any existing countdown
        clearInterval(countdown);
        
        countdownElement.style.display = 'block';


        let timeRemaining = duration;
        countdownElement.textContent = (timeRemaining / 1000).toFixed(1);
        countdown = setInterval(() => {
            timeRemaining -= 100;
            if(timeRemaining <= 0) {
                clearInterval(countdown);
                countdownElement.textContent = '';
                return
            }
            countdownElement.textContent = (timeRemaining / 1000).toFixed(1)
        }, 100)
    }


    // Show popup when changing turns
    function showTurnPopup() {
        turnMessage.textContent = `${currentPlayer.name}'s Turn`;
        turnPopup.style.display = 'flex';
        attacksRemaining.style.display = 'none';
    }


    // Hide turn popup when continue is clicked
    function hideTurnPopup() {
        turnPopup.style.display = 'none';
        switchingPlayers = false;

        if (attackMode === 'escalating attacks' && gameStarted) {
            showAttacksRemaining();
        }
    }


    // Display countdown clock
    function showCountdown() {
        countdownElement.style.display = 'block';
        randomPlacementContainer.style.display = 'none';
        startCountdown(lastShipDelay);
        confirmPlacementButton.style.display = 'flex';
        confirmPlacementButton.textContent = 'Confirm Placement'
    }

    function showPlacementMessage(){
        placementMessage.style.display = 'block';
        placementMessage.textContent = 'Click on a ship to place it again'
    }


    // Stop countdown
    function stopCountdown(){
        confirmPlacementButton.style.display = 'none';

        if (!gameStarted) {
            randomPlacementContainer.style.display = 'flex';
        }

        clearInterval(countdown);
        clearTimeout(playerSwitchTimeout);
        countdownElement.style.display = 'none';
        switchingPlayers = false;
    }


    // Confirm ship placement
    function confirmShipPlacement() {
        confirmPlacementCount += 1;
        stopCountdown();
        placementMessage.style.display = 'none';

        if(gameMode === 'pvp'){
            switchPlayers();
            showTurnPopup();
            renderShips(ships, shipsContainer);

            if(confirmPlacementCount >= 2){
                renderShipsToSink(player2.gameboard.ships, shipsContainer);
                gameStarted = true;
                randomPlacementContainer.style.display = 'none';
            }

        } else if(gameMode === 'pvc'){
            renderShipsToSink(player2.gameboard.ships, shipsContainer);
            gameStarted = true;
            randomPlacementContainer.style.display = 'none';
            if (attackMode === 'escalating attacks') {
                showAttacksRemaining();
            }
        }

        if (attackMode === 'escalating attacks' && gameStarted) {
            showAttacksRemaining();
        }
    }


    // -----------------------------------------------------
    // Attacking
    // -----------------------------------------------------


    function attackChecks(event) {
        const currentPlayerShipCount = currentPlayer === player1 ? totalShips1 : totalShips2;
        const otherPlayerShipCount = otherPlayer === player1 ? totalShips1 : totalShips2;

        if (gameOver) return false;
        if (!gameStarted) return false;
        if (switchingPlayers) return false;

        // Stop if the game hasn't started
        if (!currentPlayer) return false;

        // Prevent attacking your own board
        if (gameMode === 'pvc' && event.currentTarget === board1) return false;
        if (gameMode === 'pvp' && event.currentTarget === currentPlayerElement) return false;

        // Check if both players have all 5 ships placed
        if (currentPlayer.gameboard.ships.length !== currentPlayerShipCount || otherPlayer.gameboard.ships.length !== otherPlayerShipCount) {
            return false;
        }

        return true;
    }


    function endGame(winner) {

        if (gameOver) return;

        gameOver = true;
        switchingPlayers = true;

        // Stop any existing timers
        clearInterval(countdown);
        clearTimeout(playerSwitchTimeout);

        setTimeout(() => {
            renderBoard(player1.gameboard, board1, true);
            renderBoard(player2.gameboard, board2, true);
            renderWinner(winnerElement, winner);

            gameModeElement.style.display = 'flex';
            winnerElement.style.display = 'flex';
            randomPlacementContainer.style.display = 'none';
            attacksRemaining.style.display = 'none';

        }, turnSwitchDelay);
    }


    function clickedSquare(event) {
        // Find the clicked board square
        const square = event.target.closest('.square');
        if (!square) return;

        // Get coordinates
        const row = parseInt(square.dataset.row);
        const column = parseInt(square.dataset.column);

        return [row, column];
    }

    
    function alreadyAttacked(targetPlayer, coordinates){
        // Find already attacked squares
        return targetPlayer.gameboard.attackedCoordinates.some((attack) => {
            return attack[0] === coordinates[0] && attack[1] === coordinates[1];
        });
    }

    async function computerTurnClassic() {
        if (gameMode === 'pvp') return;

        // Prevent another attack while the torpedo is travelling
        switchingPlayers = true;

        // Get the computer's chosen coordinates
        const coordinates = player2.computerAttack(player1);

        if (!coordinates) {
            switchingPlayers = false;
            return;
        }

        const [row, column] = coordinates;

        // Find the target square on Player 1's board
        const targetSquare = board1.querySelector(
            `[data-row="${row}"][data-column="${column}"]`
        );

        if (!targetSquare) {
            switchingPlayers = false;
            return;
        }

        // Animate the torpedo from the computer's board
        await animateTorpedo(player2Cannon, targetSquare, player2Cannon, false, -15);

        // Execute the attack after the animation
        const isHit = player2.attack(player1, coordinates);

        // Show the impact effect
        animateImpact(targetSquare, isHit);

        // Update Player 1's board
        renderBoard(player1.gameboard, board1, player1.showShips, coordinates);

        if (player1.gameboard.allShipsSunk()) {
            endGame(player2);
            return;
        }

        switchingPlayers = false;
    }

    async function computerTurnEscalting() {

        attacksRemaining.style.display = 'flex';

        const totalAttacks = turnNumber;

        // Show the starting number before the first attack
        attackCount.textContent = totalAttacks;

        for (let i = 0; i < totalAttacks; i++) {

            if (gameOver) return;

            // Get the computer's chosen coordinates
            const coordinates = player2.computerAttack(player1);

            if (!coordinates) return;

            const [row, column] = coordinates;

            // Find the target square on Player 1's board
            const targetSquare = board1.querySelector(
                `[data-row="${row}"][data-column="${column}"]`
            );

            if (!targetSquare) return;

            // Animate the torpedo
            await animateTorpedo(player2Cannon, targetSquare, player2Cannon, false, -15);

            if (gameOver) return;

            // Execute the attack
            const isHit = player2.attack(player1, coordinates);

            // Show the impact effect
            animateImpact(targetSquare, isHit);

            // Check if the computer just sank one of Player 1's ships
            const newShipsRemaining = player1.gameboard.ships
                .filter(ship => !ship.isSunk()).length;

            if (gameStarted && newShipsRemaining < ships1Remaining) {
                player1MegaAttack = true;
            }

            ships1Remaining = newShipsRemaining;

            // Update the counter
            attackCount.textContent = totalAttacks - (i + 1);

            // Update Player 1's board
            renderBoard(player1.gameboard, board1, player1.showShips, coordinates);

            if (player1.gameboard.allShipsSunk()) {
                attacksRemaining.style.display = 'none';
                endGame(player2);
                return;
            }

            // Brief pause between torpedoes
            if (i < totalAttacks - 1) {
                await new Promise(resolve => setTimeout(resolve, 300));
            }
        }

        // Handle the end of the computer's turn
        timesAttacked = 0;
        turnNumber += 1;
        computerMegaAttack = false;

        renderBoard(player1.gameboard, board1, player1.showShips);
        showAttacksRemaining();

        switchingPlayers = false;
    }



    function switchTurnsCheck(){
        // Switch turns for human vs human
        if (gameMode === 'pvp') {
            if (attackMode === 'classic'){
                switchingPlayers = true;
                setTimeout(() => {
                    switchPlayers();
                    showTurnPopup();
                    switchingPlayers = false;
                }, turnSwitchDelay);
            }
            else if(attackMode === 'escalating attacks'){
                if(timesAttacked + 1 >= turnNumber){
                    switchingPlayers = true;

                    // Show 0 for the final attack
                    attackCount.textContent = 0;

                    setTimeout(() => {
                        turnNumber += 1;
                        timesAttacked = 0;
                        switchPlayers();
                        showTurnPopup();
                        switchingPlayers = false;
                    }, turnSwitchDelay);
                } else {
                    timesAttacked += 1;
                    showAttacksRemaining();

                    switchingPlayers = false;
                }
            }
        }
    }

    function previewAttack(event){

        if (!gameStarted) return;

        if (gameMode === 'pvc' && event.currentTarget !== board2) return;
        if (gameMode === 'pvp' && event.currentTarget === currentPlayerElement) return;
        if (switchingPlayers || gameOver) return;

        const megaAttackAvailable = currentPlayer === player1
            ? player1MegaAttack
            : player2MegaAttack;

        // Remove previous preview
        event.currentTarget.querySelectorAll('.attack-preview').forEach(square => {
            square.classList.remove('attack-preview');
        });

        event.currentTarget.querySelectorAll('.mega-attack-preview').forEach(square => {
            square.classList.remove('mega-attack-preview');
        });

        // Find the closest square to the pointer
        const square = event.target.closest('.square');

        // Return if no square found
        if (!square) return;

        // Get row and column of square being hovered over
        const row = parseInt(square.dataset.row);
        const column = parseInt(square.dataset.column);

        const directions = [
            [0, 0],   // Center
            [-1, 0],  // Up
            [1, 0],   // Down
            [0, -1],  // Left
            [0, 1],   // Right
            [-1, -1], // Top left
            [-1, 1],  // Top right
            [1, -1],  // Bottom left
            [1, 1]    // Bottom right
        ];

        // Find the board square matching the coordinates
        const previewAttack = event.currentTarget.querySelector(
            `[data-row="${row}"][data-column="${column}"]`
        );

        if (megaAttackAvailable && currentPlayer.gameboard.size > 14) {

            directions.forEach(([rowOffset, columnOffset]) => {

                const previewSquare = event.currentTarget.querySelector(
                    `[data-row="${row + rowOffset}"][data-column="${column + columnOffset}"]`
                );

                if (previewSquare) {
                    previewSquare.classList.add('mega-attack-preview');
                }
            });

        } else {
            previewAttack.classList.add('attack-preview');
        }
    }


    // Attack sequence
    async function humanAttackClick(event) {

        if (!attackChecks(event)) return;

        switchingPlayers = true;

        const coordinates = clickedSquare(event);
        if (!coordinates) {
            switchingPlayers = false;
            return;
        }

        const [row, column] = coordinates;

        const targetPlayer = gameMode === 'pvc' ? player2 : otherPlayer;

        // Find the board the human is attacking from
        const startBoard = currentPlayer === player1 ? board1 : board2;

        // Find the target square on the opponent's board
        const targetSquare = otherPlayerElement.querySelector(
            `[data-row="${row}"][data-column="${column}"]`
        );

        if (alreadyAttacked(targetPlayer, coordinates)) {
            switchingPlayers = false;
            return;
        }

        // Human player attacks computer
        if (gameMode === 'pvc') {
            let isHit;

            if (currentPlayer.gameboard.size > 14 && player1MegaAttack) {

                const results = currentPlayer.megaAttack(targetPlayer, coordinates);

                player1MegaAttack = false;

                await animateMegaAttack(startBoard, otherPlayerElement, results, player1Cannon);

            } else {
                const cannon = currentPlayer === player1 ? player1Cannon : player2Cannon;

                const verticalOffset = currentPlayer === player2 ? -15 : 0;

                await animateTorpedo(cannon, targetSquare, cannon, false, verticalOffset);

                isHit = currentPlayer.attack(targetPlayer, coordinates);

                // Show the normal impact effect
                animateImpact(targetSquare, isHit);
            }

            renderBoard(player2.gameboard, board2, player2.showShips, [row, column]);
            renderBoard(player1.gameboard, board1, player1.showShips);
            renderShipsToSink(targetPlayer.gameboard.ships, shipsContainer)
        } else {
            // pvp
            const megaAttackAvailable = currentPlayer === player1
                ? player1MegaAttack
                : player2MegaAttack;

            if (currentPlayer.gameboard.size > 14 && megaAttackAvailable) {

                const results = currentPlayer.megaAttack(targetPlayer, coordinates);

                if (currentPlayer === player1) {
                    player1MegaAttack = false;
                } else {
                    player2MegaAttack = false;
                }

                const cannon = currentPlayer === player1 ? player1Cannon : player2Cannon;

                await animateMegaAttack(startBoard, otherPlayerElement, results, cannon);

            } else {
                const cannon = currentPlayer === player1 ? player1Cannon : player2Cannon;

                const verticalOffset = currentPlayer === player2 ? -8 : 0;
                await animateTorpedo(cannon, targetSquare, cannon, false, verticalOffset);

                const isHit = currentPlayer.attack(targetPlayer, coordinates);
                animateImpact(targetSquare, isHit);
            }

            // Render opponent's board
            renderBoard(otherPlayer.gameboard, otherPlayerElement, otherPlayer.showShips, [row, column]);
            renderShipsToSink(targetPlayer.gameboard.ships, shipsContainer)
        }

        // Check winner
        if (targetPlayer.gameboard.allShipsSunk()) {
            endGame(currentPlayer);
            return;
        }

        newComputerShipsRemaining = player2.gameboard.ships.filter(ship => !ship.isSunk()).length;

        // Computer opponent's turn
        if (gameMode === 'pvc') {

            if (attackMode === 'classic') {
                computerTurnClassic();

            } else if (attackMode === 'escalating attacks') {
                timesAttacked += 1;

                if (timesAttacked >= turnNumber) {
                    attacksRemaining.style.display = 'none';
                    timesAttacked = 0;
                    turnNumber += 1;

                    // MegaAttack check
                    if (gameStarted && newComputerShipsRemaining < computerShipsRemaining) {
                        computerMegaAttack = true;
                    }
                    computerShipsRemaining = newComputerShipsRemaining;

                    switchingPlayers = true;

                    // MegaAttack
                    if (computerMegaAttack && player2.gameboard.size > 14) {

                        // Execute the computer's mega attack and collect its results
                        const results = player2.computerMegaAttack(player1);

                        // Animate the torpedo and its impacts
                        await animateMegaAttack(board2, board1, results, player2Cannon);

                        // Update Player 1's board
                        renderBoard(player1.gameboard, board1, player1.showShips);

                        // Update remaining ships
                        ships1Remaining = player1.gameboard.ships
                            .filter(ship => !ship.isSunk()).length;

                        // Check whether the mega attack won the game
                        if (player1.gameboard.allShipsSunk()) {
                            endGame(player2);
                            return;
                        }
                    }

                    computerTurnEscalting();
                } else {
                    showAttacksRemaining();
                    switchingPlayers = false;
                }
            }

        } else {
            switchTurnsCheck();
        }
    }

    function showAttacksRemaining() {
        attacksRemaining.style.display = 'flex';

        const megaAttackAvailable = currentPlayer === player1
            ? player1MegaAttack
            : player2MegaAttack;

        if (megaAttackAvailable && currentPlayer.gameboard.size > 14) {
            attackCount.textContent = 'MEGA';
            attackCount.classList.add('mega');
        } else {
            attackCount.textContent = turnNumber - timesAttacked;
            attackCount.classList.remove('mega');
        }

        attacksLabel.textContent = megaAttackAvailable && currentPlayer.gameboard.size > 14
            ? 'MEGA ATTACK AVAILABLE'
            : 'ATTACKS REMAINING';
    }


    // ------------------------------------------
    // EVENT LISTENERS
    // ------------------------------------------

    startButton.addEventListener('click', () => {
        customPopup.style.display = 'none';
    });

    // Board interactions
    board1.addEventListener('click', humanAttackClick);
    board2.addEventListener('click', humanAttackClick);

    board1.addEventListener('click', humanPlaceShip);
    board2.addEventListener('click', humanPlaceShip);

    board1.addEventListener('click', pickUpShipFromBoard);
    board2.addEventListener('click', pickUpShipFromBoard);

    board1.addEventListener('mouseover', previewShip);
    board2.addEventListener('mouseover', previewShip);

    board1.addEventListener('mouseover', previewAttack);
    board2.addEventListener('mouseover', previewAttack);

    // Ship selection and direction
    shipsContainer.addEventListener('click', shipClick);
    shipsContainer.addEventListener('click', directionClick);

    // Game mode selection
    pvpButton.addEventListener('click', pvpClick);
    pvcButton.addEventListener('click', pvcClick);

    // Game controls
    continueButton.addEventListener('click', hideTurnPopup);
    confirmPlacementButton.addEventListener('click', confirmShipPlacement);
    
}

export default gameController;
export { centerScreen };