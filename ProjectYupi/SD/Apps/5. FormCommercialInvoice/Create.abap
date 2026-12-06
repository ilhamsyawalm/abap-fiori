CLASS lhc_ztest_sd_r_hcii DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PUBLIC SECTION.
    DATA : gt_delivery TYPE RANGE OF vbeln.
  PRIVATE SECTION.

    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      keys REQUEST requested_authorizations FOR ztest_sd_r_hcii RESULT result.

*    METHODS get_global_authorizations FOR GLOBAL AUTHORIZATION
*      REQUEST requested_authorizations FOR ztest_sd_r_hcii RESULT result.
*
*    METHODS create FOR MODIFY
*       entities FOR CREATE ztest_sd_r_hcii.
*
*    METHODS update FOR MODIFY
*       entities FOR UPDATE ztest_sd_r_hcii.
*
*    METHODS delete FOR MODIFY
*       keys FOR DELETE ztest_sd_r_hcii.

    METHODS read FOR READ
       keys FOR READ ztest_sd_r_hcii RESULT result.

    METHODS lock FOR LOCK
       keys FOR LOCK ztest_sd_r_hcii.

    METHODS rba_items FOR READ
       keys_rba FOR READ ztest_sd_r_hcii\_items FULL result_requested RESULT result LINK association_links.

    METHODS cba_items FOR MODIFY
       entities_cba FOR CREATE ztest_sd_r_hcii\_items.
    METHODS get_instance_features FOR INSTANCE FEATURES
      keys REQUEST requested_features FOR ztest_sd_r_hcii RESULT result.

    METHODS getdefaultsforcreatedata FOR READ
       keys FOR FUNCTION ztest_sd_r_hcii~getdefaultsforcreatedata RESULT result.

    METHODS createdata FOR MODIFY
       keys FOR ACTION ztest_sd_r_hcii~createdata RESULT result.

ENDCLASS.

CLASS lhc_ztest_sd_r_hcii IMPLEMENTATION.

  METHOD get_instance_authorizations.
  ENDMETHOD.

*  METHOD get_global_authorizations.
*  ENDMETHOD.
*
*  METHOD create.
*  ENDMETHOD.
*
*  METHOD update.
*  ENDMETHOD.
*
*  METHOD delete.
*  ENDMETHOD.

  METHOD read.
  ENDMETHOD.

  METHOD lock.
  ENDMETHOD.

  METHOD rba_items.
  ENDMETHOD.

  METHOD cba_items.
  ENDMETHOD.

  METHOD get_instance_features.
  ENDMETHOD.

  METHOD getdefaultsforcreatedata.
  ENDMETHOD.

  METHOD createdata.
    LOOP AT keys INTO DATA(ls_key).
      " Check if else: 'C' = create/modify, 'D' = delete
      IF ls_key-%param-zprocess = 'C'.
       if ls_key-%param-zdoc_number_ci_indo is initial.
            APPEND VALUE #(
              %msg = new_message(
                       id       = 'SY'
                       number   = '002'
                       severity = if_abap_behv_message=>severity-error
                       v1       = |Document Number tidak boleh kosong.|
                     )
            ) TO reported-ztest_sd_r_hcii.

            APPEND VALUE #(
              %tky = ls_key-%tky
            ) TO failed-ztest_sd_r_hcii.
            CONTINUE.
       endif.
        IF ls_key-%param-zuuid IS NOT INITIAL.
          "Modify
        ELSE.
          "Create
          SELECT zuuid, zdoc_number_ci_indo
            FROM zyupi_sd_t_hcii
            WHERE zdoc_number_ci_indo = @ls_key-%param-zdoc_number_ci_indo
            INTO TABLE @DATA(lt_header).

          IF sy-subrc = 0.
            APPEND VALUE #(
              %msg = new_message(
                       id       = 'SY'
                       number   = '002'
                       severity = if_abap_behv_message=>severity-error
                       v1       = |Document Number { ls_key-%param-zdoc_number_ci_indo } sudah digunakan.|
                     )
            ) TO reported-ztest_sd_r_hcii.
            APPEND VALUE #(
              %tky = ls_key-%tky
            ) TO failed-ztest_sd_r_hcii.
            CONTINUE.
          ELSE.
            " 1. CID unik per header
            TRY.
                DATA(lv_cid_h) = cl_system_uuid=>create_uuid_x16_static( ).
              CATCH cx_uuid_error.
                APPEND VALUE #( %tky = ls_key-%tky
                  %msg = new_message_with_text(
                           severity = if_abap_behv_message=>severity-error
                           text     = |Failed to generate UUID| ) )
                  TO reported-ztest_sd_r_hcii.
                APPEND VALUE #( %tky = ls_key-%tky ) TO failed-ztest_sd_r_hcii.
                CONTINUE.
            ENDTRY.

            DATA(ls_p) = ls_key-%param.

            " 2. Header
            DATA lt_hdr  TYPE TABLE FOR CREATE zyupi_sd_r_hcii.
            DATA lt_item TYPE TABLE FOR CREATE zyupi_sd_r_hcii\_items.

            lt_hdr = VALUE #( (
              %cid                = lv_cid_h
              zuuid               = lv_cid_h
              zdoc_number_ci_indo = ls_p-zdoc_number_ci_indo
              zdoc_date_ci_indo   = ls_p-zdoc_date_ci_indo
              zdoc_number_ci_int  = ls_p-zdoc_number_ci_int
              zsoldtoparty        = ls_p-zsoldtoparty
              zshiptoparty        = ls_p-zshiptoparty
              zcont_type          = ls_p-zcont_type
              zcont_seal_1        = ls_p-zcont_seal_1
              zcont_seal_2        = ls_p-zcont_seal_2
              zheader_note        = ls_p-zheader_note
              zfooter_note        = ls_p-zfooter_note
              zfooter_note_pl     = ls_p-zfooter_note_pl
              %control = VALUE #(
                zdoc_number_ci_indo = if_abap_behv=>mk-on
                zdoc_date_ci_indo   = if_abap_behv=>mk-on
                zdoc_number_ci_int  = if_abap_behv=>mk-on
                zsoldtoparty        = if_abap_behv=>mk-on
                zshiptoparty        = if_abap_behv=>mk-on
                zcont_type          = if_abap_behv=>mk-on
                zcont_seal_1        = if_abap_behv=>mk-on
                zcont_seal_2        = if_abap_behv=>mk-on
                zheader_note        = if_abap_behv=>mk-on
                zfooter_note        = if_abap_behv=>mk-on
                zfooter_note_pl     = if_abap_behv=>mk-on ) ) ).

            " 3. Item (child dari header di atas lewat %cid_ref)
            lt_item = VALUE #( (
              %cid_ref = lv_cid_h
              %target  = VALUE #( FOR it IN ls_p-_items INDEX INTO i (
                %cid                     = |{ lv_cid_h }_I{ i }|
                zuuid                    = lv_cid_h
                zdoc_number_ci_indo_item = it-zdoc_number_ci_indo_item
                zdoc_number_ci_indo      = ls_p-zdoc_number_ci_indo
                zdelivery_number         = it-zdelivery_number
                zdelivery_item           = it-zdelivery_item
                zproduct                 = it-zproduct
                zproduct_desc            = it-zproduct_desc
                zquantity                = it-zquantity
                zbaseunit                = it-zbaseunit
                zcif_int_price           = it-zcif_int_price
                zfob_int_price           = it-zfob_int_price
                zcif_indo_price          = it-zcif_indo_price
                zfob_indo_price          = it-zfob_indo_price
                zcurrency                = it-zcurrency
                zref_po_country          = it-zref_po_country
                zconsealtara             = it-zconsealtara
                %control = VALUE #(
                  zdoc_number_ci_indo_item = if_abap_behv=>mk-on
                  zdoc_number_ci_indo      = if_abap_behv=>mk-on
                  zdelivery_number         = if_abap_behv=>mk-on
                  zdelivery_item           = if_abap_behv=>mk-on
                  zproduct                 = if_abap_behv=>mk-on
                  zproduct_desc            = if_abap_behv=>mk-on
                  zquantity                = if_abap_behv=>mk-on
                  zbaseunit                = if_abap_behv=>mk-on
                  zcif_int_price           = if_abap_behv=>mk-on
                  zfob_int_price           = if_abap_behv=>mk-on
                  zcif_indo_price          = if_abap_behv=>mk-on
                  zfob_indo_price          = if_abap_behv=>mk-on
                  zcurrency                = if_abap_behv=>mk-on
                  zref_po_country          = if_abap_behv=>mk-on
                  zconsealtara             = if_abap_behv=>mk-on ) ) ) ) ).

            " 4. Eksekusi
            MODIFY ENTITIES OF zyupi_sd_r_hcii
              ENTITY zyupi_sd_r_hcii CREATE FROM lt_hdr
              ENTITY zyupi_sd_r_hcii CREATE BY \_items FROM lt_item
              MAPPED   DATA(ls_mapped)
              FAILED   DATA(ls_failed)
              REPORTED DATA(ls_reported).

            " 5. Hasil
            IF ls_failed IS NOT INITIAL.
              APPEND VALUE #( %tky = ls_key-%tky ) TO failed-ztest_sd_r_hcii.
              APPEND VALUE #( %tky = ls_key-%tky
                %msg = new_message_with_text(
                         severity = if_abap_behv_message=>severity-error
                         text     = |Failed to create document { ls_p-zdoc_number_ci_indo }| ) )
                TO reported-ztest_sd_r_hcii.
            ELSE.
              APPEND VALUE #( %tky = ls_key-%tky
                %msg = new_message_with_text(
                         severity = if_abap_behv_message=>severity-success
                         text     = |Document { ls_p-zdoc_number_ci_indo } created| ) )
                TO reported-ztest_sd_r_hcii.
            ENDIF.
          ENDIF.
        ENDIF.
      ELSEIF ls_key-%param-zprocess = 'D'.

        " Logic delete

      ENDIF.

    ENDLOOP.
  ENDMETHOD.


ENDCLASS.

CLASS lhc_ztest_sd_r_icii DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.

*    METHODS update FOR MODIFY
*       entities FOR UPDATE ztest_sd_r_icii.

*    METHODS delete FOR MODIFY
*       keys FOR DELETE ztest_sd_r_icii.

    METHODS read FOR READ
       keys FOR READ ztest_sd_r_icii RESULT result.

    METHODS rba_header FOR READ
       keys_rba FOR READ ztest_sd_r_icii\_header FULL result_requested RESULT result LINK association_links.

ENDCLASS.

CLASS lhc_ztest_sd_r_icii IMPLEMENTATION.

*  METHOD update.
*  ENDMETHOD.
*
*  METHOD delete.
*  ENDMETHOD.

  METHOD read.
  ENDMETHOD.

  METHOD rba_header.
  ENDMETHOD.

ENDCLASS.

CLASS lsc_ztest_sd_r_hcii DEFINITION INHERITING FROM cl_abap_behavior_saver.
  PROTECTED SECTION.

    METHODS finalize REDEFINITION.

    METHODS check_before_save REDEFINITION.

    METHODS save REDEFINITION.

    METHODS cleanup REDEFINITION.

    METHODS cleanup_finalize REDEFINITION.

ENDCLASS.

CLASS lsc_ztest_sd_r_hcii IMPLEMENTATION.

  METHOD finalize.
  ENDMETHOD.

  METHOD check_before_save.
  ENDMETHOD.

  METHOD save.
  ENDMETHOD.

  METHOD cleanup.
  ENDMETHOD.

  METHOD cleanup_finalize.
  ENDMETHOD.

ENDCLASS.